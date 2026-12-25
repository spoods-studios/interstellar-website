const TAU = Math.PI * 2;

type Random = () => number;
type Point = number[];
type Make = (random: Random) => Point;
type Steps<T> = Generator<void, T>;
/* Share of the dots, how one is made, and what the shader gets from it. A part without the
   last is made from its index alone. */
type Part =
  | [share: number, make: Make, value: (p: Point) => Point]
  | [share: number, make: (k: number) => Point];

export interface Land {
  w: number;
  h: number;
  bits: Uint8Array;
}

function landAt(land: Land, lon: number, lat: number) {
  const x = Math.min(land.w - 1, Math.floor((lon / TAU + 0.5) * land.w));
  const y = Math.min(land.h - 1, Math.floor((0.5 - lat / Math.PI) * land.h));
  return land.bits[y * land.w + x] > 127;
}

const frac = (x: number) => x - Math.floor(x);
function seeded(a: number): Random {
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* Dots that keep their distance from each other, as in the logo. make(random) gives
   [x, y, z, ...values]; the distance is measured in x, y, z and shrinks as places fill up,
   so any first part of the list is evenly spread too. */
function* spread(n: number, seed: number, make: Make): Steps<Point[]> {
  const random = seeded(seed),
    out: Point[] = [],
    first = Array.from({ length: 200 }, () => make(random));
  const low = [0, 1, 2].map((k) => Math.min(...first.map((p) => p[k]))),
    size = Math.max(...[0, 1, 2].map((k) => Math.max(...first.map((p) => p[k])) - low[k]));
  const SLOTS = 1 << 16,
    head = new Int32Array(SLOTS),
    link = new Int32Array(n),
    at = new Float32Array(n * 3);
  let r = size / 8,
    misses = 0;
  const slot = (a: number, b: number, c: number) =>
    (Math.imul(a, 73856093) ^ Math.imul(b, 19349663) ^ Math.imul(c, 83492791)) & (SLOTS - 1);
  const add = (i: number) => {
    const h = slot(
      Math.floor(at[i * 3] / r),
      Math.floor(at[i * 3 + 1] / r),
      Math.floor(at[i * 3 + 2] / r)
    );
    link[i] = head[h] - 1;
    head[h] = i + 1;
  };
  let turns = 0;
  while (out.length < n) {
    if (++turns % 128 === 0) yield;
    const p = make(random),
      x = p[0],
      y = p[1],
      z = p[2];
    const a = Math.floor(x / r),
      b = Math.floor(y / r),
      c = Math.floor(z / r),
      rr = r * r;
    let free = true;
    for (let k = 0; k < 27 && free; k++) {
      for (
        let q = head[slot(a + (k % 3) - 1, b + (((k / 3) | 0) % 3) - 1, c + ((k / 9) | 0) - 1)] - 1;
        q >= 0;
        q = link[q]
      ) {
        const dx = at[q * 3] - x,
          dy = at[q * 3 + 1] - y,
          dz = at[q * 3 + 2] - z;
        if (dx * dx + dy * dy + dz * dz < rr) {
          free = false;
          break;
        }
      }
    }
    if (free) {
      at.set([x, y, z], out.length * 3);
      out.push(p);
      add(out.length - 1);
      misses = 0;
    } else if (++misses > 14) {
      r *= 0.92;
      misses = 0;
      head.fill(0);
      for (let i = 0; i < out.length; i++) add(i);
    }
  }
  return out;
}
/* A stream that starts again at its beginning: bend its length into a ring. */
const ring = (u: number, length: number) => [
  (Math.cos(TAU * u) * length) / TAU,
  (Math.sin(TAU * u) * length) / TAU,
];

/* Deals the dots of a shape to its parts, by share. The sky keeps every 19th dot. */
const isSky = (i: number) => i % 19 === 7;
function* deal(n: number, salt: number, parts: Part[]): Steps<Float32Array> {
  const total = parts.reduce((s, p) => s + p[0], 0),
    counts = parts.map(() => 0),
    makers: ((k: number) => Point)[] = [];
  for (const [k, part] of parts.entries()) {
    if (part.length === 2) {
      makers.push(part[1]);
      continue;
    }
    const [share, make, value] = part;
    const dots = yield* spread(
      Math.ceil((n * share) / total) + 8,
      (k * 977 + salt * 1e4) | 0,
      make
    );
    makers.push((j) => value(dots[j % dots.length]));
  }
  const data = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    if (isSky(i)) continue;
    let h = frac(i * 0.6180339887 + salt) * total,
      k = 0;
    while (h >= parts[k][0] && k < parts.length - 1) h -= parts[k++][0];
    data.set(makers[k](counts[k]++), i * 4);
    if (i % 512 === 0) yield;
  }
  return data;
}

/* Heights in metres, radius in metres. */
const HULL = [
  [0, 5.03],
  [42, 5.03],
  [67, 5.03],
  [73, 3.3],
  [85.5, 3.3],
  [94, 1.95],
  [101.5, 1.95],
  [105, 0.45],
  [105.1, 0.33],
  [110.6, 0.33],
];
function hullTable() {
  const T: Point[] = [];
  let sum = 0;
  for (let k = 1; k < HULL.length; k++) {
    const [y0, r0] = HULL[k - 1],
      [y1, r1] = HULL[k],
      n = Math.max(1, Math.round((y1 - y0) * 4));
    for (let j = 0; j < n; j++) {
      const y = y0 + ((y1 - y0) * (j + 0.5)) / n,
        r = r0 + ((r1 - r0) * (j + 0.5)) / n;
      sum += (Math.max(r, 0.9) * (y1 - y0)) / n;
      T.push([sum, y, r]);
    }
  }
  return { T, sum };
}
function hullAt(H: ReturnType<typeof hullTable>, u: number) {
  const want = u * H.sum;
  let lo = 0,
    hi = H.T.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (H.T[mid][0] < want) lo = mid + 1;
    else hi = mid;
  }
  return H.T[lo];
}
function blackPaint(y: number, turn: number) {
  const quarter = Math.floor(turn * 4) % 2 === 0;
  if (y < 11 || (y > 19 && y < 26) || (y > 36 && y < 42)) return quarter;
  if (y > 67 && y < 73) return quarter;
  return (y > 61.5 && y < 62.6) || (y > 84.4 && y < 85.5);
}

export function shapePlans(n: number, land: Land): (() => Steps<Float32Array>)[] {
  const H = hullTable();
  const gauss = (x: number) => x * (0.62 + 1.38 * x * x);
  const ball = (R: Random) => {
    const z = 2 * R() - 1,
      a = TAU * R(),
      c = Math.sqrt(1 - z * z);
    return [c * Math.cos(a), c * Math.sin(a), z];
  };

  const beam = (arm: number): Part => [
    0.4,
    (R: Random) => {
      const u = R(),
        x = 2 * R() - 1;
      return [...ring(u, 378), x * 125, u, x, R()];
    },
    (p) => [p[3], gauss(p[4]), (p[5] - 0.5) * 0.7, arm],
  ];
  const LOOPS = [0, 1, 1, 2, 2, 2];
  return [
    () =>
      deal(n, 0.11, [
        beam(0),
        beam(1),
        [0.11, ball, (p) => [p[0], p[1], p[2], 2]],
        [
          0.027,
          (k: number) => [
            frac(Math.floor(k / 12) * 0.6180339887 + (k % 12) * 0.29),
            LOOPS[(k >> 1) % 6],
            k % 2 ? 1 : -1,
            3,
          ],
        ],
      ]),
    () =>
      deal(n, 0.37, [
        [
          0.84,
          ball,
          (p) => [p[0], p[2], p[1], landAt(land, Math.atan2(p[0], p[1]), Math.asin(p[2])) ? 1 : 0],
        ],
        [
          0.06,
          (R: Random) => {
            const u = R(),
              v = R();
            return [...ring(u, 6), v * 0.1, u, v];
          },
          (p) => [TAU * p[3], -Math.log(1 - p[4] * 0.97) * 0.022, 0, 2],
        ],
        [0.022, (k: number) => [frac(k * 0.6180339887), 0, 0, 3]],
        [
          0.013,
          (R: Random) => {
            const u = R() - 0.5,
              v = R();
            return [u * 0.7, v * 1.5, 0, u, v];
          },
          ([, , , u, v]) => {
            if (v < 0.55) return [u * 0.56, -0.55 + (v / 0.55) * 0.85, 1, 4];
            if (v < 0.8) {
              const t = (v - 0.55) / 0.25;
              return [u * 0.56 * (1 - t * 0.75), 0.36 + t * 0.42, 1, 4];
            }
            const t = (v - 0.8) / 0.2;
            return [u * (0.16 + 0.26 * t), -0.62 - t * 0.3, 0, 4];
          },
        ],
      ]),
    () =>
      deal(n, 0.53, [
        [
          0.8,
          (R: Random) => {
            const u = R(),
              v = 2 * R() - 1;
            return [...ring(u, 0.24), v * 0.3, u, v];
          },
          (p) => [p[3], p[4], 0, 0],
        ],
        [
          0.2,
          (R: Random) => {
            const u = R(),
              v = R();
            return [u * 3, v * 0.1, 0, u, v];
          },
          (p) => [(p[3] - 0.5) * 3, -Math.log(1 - p[4] * 0.985) * 0.0045, 0, 1],
        ],
      ]),
    () =>
      deal(n, 0.71, [
        [
          0.33,
          (R: Random) => {
            const [, y, r] = hullAt(H, R()),
              v = R(),
              a = TAU * v;
            return [r * Math.cos(a), y, r * Math.sin(a), v];
          },
          (p) => [p[0], p[1], p[2], blackPaint(p[1], p[3]) ? 1 : 0],
        ],
        [
          0.02,
          (R: Random) => {
            const a = (Math.floor(R() * 4) * Math.PI) / 2 + Math.PI / 4,
              y = -1.5 + 9 * R(),
              r = 5 + R() * 4.2 * Math.min(1, (7.5 - y) / 5);
            return [r * Math.cos(a), y, r * Math.sin(a)];
          },
          (p) => [p[0], p[1], p[2], 0],
        ],
        [
          0.03,
          (R: Random) => {
            const bell = Math.floor(R() * 5),
              a = (bell * Math.PI) / 2,
              off = bell === 4 ? 0 : 3.4;
            const u = R(),
              r = 0.7 + 1.15 * Math.sqrt(u),
              b = TAU * R();
            return [
              off * Math.cos(a) + r * Math.cos(b),
              -5.4 * u,
              off * Math.sin(a) + r * Math.sin(b),
            ];
          },
          (p) => [p[0], p[1], p[2], 2],
        ],
        [
          0.62,
          (R: Random) => {
            const u = R(),
              r = Math.sqrt(R()) * 1.15,
              a = TAU * R();
            return [...ring(u, 1.75), r * Math.cos(a) * 0.22, u, r * Math.cos(a), r * Math.sin(a)];
          },
          (p) => [p[3], p[4], p[5], 10],
        ],
      ]),
    () =>
      deal(n, 0.93, [
        [
          0.96,
          (R: Random) => {
            const q = Math.sqrt(0.12 + 0.88 * R()),
              a = TAU * R();
            return [
              q * Math.cos(a),
              q * Math.sin(a),
              0,
              6.02 + 15.4 * Math.pow((q - 0.3464) / 0.6536, 1.5),
              a,
            ];
          },
          (p) => [p[3], p[4], 0, 0],
        ],
        [
          0.04,
          (R: Random) => {
            const u = R(),
              v = R() - 0.5;
            return [...ring(u, 33), v, v, u];
          },
          (p) => [p[3] * 0.22, TAU * p[4], 0, 1],
        ],
      ]),
  ];
}

export function lots(n: number) {
  const data = new Float32Array(n * 4);
  for (let i = 0; i < n; i++)
    data.set(
      [
        frac(i * 0.7548776662 + 0.1),
        frac(i * 0.569840291 + 0.3),
        frac(i * 0.3819660113 + 0.7),
        isSky(i) ? 1 : 0,
      ],
      i * 4
    );
  return data;
}
export function addSky(data: Float32Array) {
  const random = seeded(12);
  for (let i = 0; i < data.length / 4; i++)
    if (isSky(i)) data.set([2 * random() - 1, (2 * random() - 1) * 1.1, 0, 0], i * 4);
  return data;
}
