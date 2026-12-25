import landUrl from '../../assets/dots/land.png?url';
import { createPace, shapeFromScroll } from './rules';
import { FRAG, PULSES, RECTS, SHAPES, VERT } from './shaders';
import { addSky, lots, shapePlans, type Land } from './shapes';

const DOTS_WIDE = 17000;
const DOTS_PHONE = 8000;
const BEAM_LIFE = 11;
const BEAM_SETTLE = 3.4;
const PULSE_LIFE = 3.2;
const ROCKET = 3;
const UNIFORMS = [
  'uStars',
  'uS',
  'uT',
  'uTp',
  'uDt',
  'uAspect',
  'uDotPx',
  'uFall',
  'uPush',
  'uMouseR',
  'uIntro',
  'uGlobe',
  'uFly',
  'uTilt',
  'uPlace',
  'uMouse',
  'uPulse',
  'uRect',
  'uLand',
] as const;

async function loadLand(): Promise<Land> {
  const img = new Image();
  img.src = landUrl;
  await img.decode();
  const canvas = document.createElement('canvas');
  canvas.width = img.width;
  canvas.height = img.height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('dots: no 2d context to read the land map');
  ctx.drawImage(img, 0, 0);
  const px = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  const bits = new Uint8Array(canvas.width * canvas.height);
  for (let i = 0; i < bits.length; i++) bits[i] = px[i * 4];
  return { w: canvas.width, h: canvas.height, bits };
}

const easeTo = (from: number, to: number, dt: number, rate: number) =>
  from + (to - from) * (1 - Math.exp(-dt * rate));

export async function initDots(stage: HTMLElement): Promise<void> {
  const canvas = stage.querySelector('canvas');
  const sky = canvas?.parentElement;
  if (!canvas || !sky) throw new Error('dots: the stage has no canvas');
  const sections = [...stage.querySelectorAll<HTMLElement>('[data-shape]')];
  const texts = [...stage.querySelectorAll<HTMLElement>('[data-dim]')];
  const stars = Number(sections.some((s) => s.dataset.shape === 'stars'));
  const nav = document.querySelector<HTMLElement>('.over-stage nav');
  if (sections.length !== SHAPES) {
    throw new Error(`dots: ${sections.length} sections for ${SHAPES} shapes`);
  }

  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const split = matchMedia('(max-aspect-ratio: 21/20)');

  const land = await loadLand();
  const count = split.matches && innerWidth < 700 ? DOTS_PHONE : DOTS_WIDE;
  const plans = shapePlans(count, land);
  const pace = createPace(count);

  let gl: WebGL2RenderingContext | null = null;
  let program: WebGLProgram;
  let uniforms: Record<(typeof UNIFORMS)[number], WebGLUniformLocation | null>;
  let vaos: WebGLVertexArrayObject[];
  let states: WebGLBuffer[];
  let shapeBuffers: WebGLBuffer[] = [];
  let turnOver = 0;

  let width = 0;
  let height = 0;
  let dpr = 1;
  let inView = true;
  let raf = 0;
  let last = 0;
  let clock = 20;
  let sinceStart = 0;
  let globe = -0.3;
  let fly = 8;
  let shape = 0;
  let shapeSpeed = 0;
  let lastScroll = 0;
  let push = 0;
  let fall = 0;
  let lastStill = -1;
  let nextPulse = 0;
  const place = new Float32Array(SHAPES * 4);
  const rects = new Float32Array(RECTS * 4);
  const pulses = new Float32Array(PULSES * 4);
  const mouse = { x: 0, y: 0, toX: 0, toY: 0, on: 0, want: 0, tiltX: 0, tiltY: 0 };

  /* The later shapes are worked out a few milliseconds per picture while the first one plays. */
  const made: Float32Array[] = [];
  let work: Generator<void, Float32Array> | null = null;
  function makeShapes(budget: number) {
    const until = performance.now() + budget;
    while (made.length < SHAPES) {
      work ??= plans[made.length]();
      const step = work.next();
      if (step.done) {
        const data = made.length ? step.value : addSky(step.value);
        made.push(data);
        work = null;
        if (gl) {
          gl.bindBuffer(gl.ARRAY_BUFFER, shapeBuffers[made.length - 1]);
          gl.bufferSubData(gl.ARRAY_BUFFER, 0, data);
          gl.bindBuffer(gl.ARRAY_BUFFER, null);
        }
      }
      if (performance.now() > until) return;
    }
  }

  function start(): boolean {
    const ctx = canvas!.getContext('webgl2', {
      alpha: false,
      antialias: false,
      depth: false,
      powerPreference: 'high-performance',
    });
    if (!ctx) return false;
    gl = ctx;
    const shader = (type: number, source: string) => {
      const s = ctx.createShader(type)!;
      ctx.shaderSource(s, source);
      ctx.compileShader(s);
      if (!ctx.getShaderParameter(s, ctx.COMPILE_STATUS) && !ctx.isContextLost()) {
        throw new Error(`dots: ${ctx.getShaderInfoLog(s)}`);
      }
      return s;
    };
    program = ctx.createProgram();
    ctx.attachShader(program, shader(ctx.VERTEX_SHADER, VERT));
    ctx.attachShader(program, shader(ctx.FRAGMENT_SHADER, FRAG));
    ctx.transformFeedbackVaryings(program, ['next'], ctx.INTERLEAVED_ATTRIBS);
    ctx.linkProgram(program);
    if (!ctx.getProgramParameter(program, ctx.LINK_STATUS) && !ctx.isContextLost()) {
      throw new Error(`dots: ${ctx.getProgramInfoLog(program)}`);
    }
    uniforms = Object.fromEntries(
      UNIFORMS.map((name) => [name, ctx.getUniformLocation(program, name)])
    ) as typeof uniforms;

    ctx.bindTexture(ctx.TEXTURE_2D, ctx.createTexture());
    ctx.texImage2D(
      ctx.TEXTURE_2D,
      0,
      ctx.R8,
      land.w,
      land.h,
      0,
      ctx.RED,
      ctx.UNSIGNED_BYTE,
      land.bits
    );
    ctx.texParameteri(ctx.TEXTURE_2D, ctx.TEXTURE_MIN_FILTER, ctx.NEAREST);
    ctx.texParameteri(ctx.TEXTURE_2D, ctx.TEXTURE_MAG_FILTER, ctx.NEAREST);
    ctx.texParameteri(ctx.TEXTURE_2D, ctx.TEXTURE_WRAP_S, ctx.REPEAT);
    ctx.texParameteri(ctx.TEXTURE_2D, ctx.TEXTURE_WRAP_T, ctx.CLAMP_TO_EDGE);

    const upload = (data: Float32Array | undefined) => {
      const buffer = ctx.createBuffer()!;
      ctx.bindBuffer(ctx.ARRAY_BUFFER, buffer);
      if (data) ctx.bufferData(ctx.ARRAY_BUFFER, data, ctx.STATIC_DRAW);
      else ctx.bufferData(ctx.ARRAY_BUFFER, count * 16, ctx.STATIC_DRAW);
      return buffer;
    };
    const lotBuffer = upload(lots(count));
    shapeBuffers = Array.from({ length: SHAPES }, (_, k) => upload(made[k]));
    states = [ctx.createBuffer()!, ctx.createBuffer()!];
    turnOver = 0;
    vaos = states.map((state) => {
      const vao = ctx.createVertexArray()!;
      ctx.bindVertexArray(vao);
      [state, lotBuffer, ...shapeBuffers].forEach((buffer, k) => {
        ctx.bindBuffer(ctx.ARRAY_BUFFER, buffer);
        if (k === 0) ctx.bufferData(ctx.ARRAY_BUFFER, count * 16, ctx.DYNAMIC_COPY);
        ctx.enableVertexAttribArray(k);
        ctx.vertexAttribPointer(k, 4, ctx.FLOAT, false, 0, 0);
      });
      return vao;
    });
    ctx.bindVertexArray(null);
    ctx.bindBuffer(ctx.ARRAY_BUFFER, null);
    ctx.enable(ctx.BLEND);
    ctx.blendFunc(ctx.ONE, ctx.ONE_MINUS_SRC_ALPHA);
    ctx.clearColor(11 / 255, 12 / 255, 18 / 255, 1);
    return true;
  }

  /* Per shape: centre x, centre y, size, dot size. Upright screens give the shape its own
     field above the text, so there it stands in the middle. */
  function measure() {
    width = sky!.clientWidth;
    height = sky!.clientHeight;
    dpr = Math.min(devicePixelRatio || 1, 2);
    canvas!.width = Math.round(width * dpr);
    canvas!.height = Math.round(height * dpr);
    const a = width / height;
    const fit = Math.min(a, 1);
    const places = split.matches
      ? [
          [0, -0.04, fit * 0.9, 0.74],
          [-fit * 0.2, -0.06, fit * 0.55, 0.68],
          [0, 0, 1, 0.8],
          [a * 0.05, 0, 0.82, 0.72],
          [0, -0.05, fit * 0.94, 0.6],
        ]
      : [
          [a * 0.37, 0.01, 0.89, 1],
          [a * 0.315, 0, Math.min(0.54, a * 0.305), 1],
          [0, 0, 1, 1],
          [a * 0.36, -0.16, 0.94, 1],
          [0, 0.2, Math.min(1.2, a * 0.8), 1],
        ];
    places.forEach((p, k) => place.set(p, k * 4));
  }

  /* A shape rests while its text is pinned; on the way to the next section it flows over. */
  const shapeHere = () =>
    shapeFromScroll(
      scrollY,
      innerHeight,
      sections.map((s) => stage.offsetTop + s.offsetTop),
      split.matches ? height * 0.35 : 0
    );

  function readTexts() {
    rects.fill(0);
    let k = 0;
    const half = height / 2;
    const top = sky!.getBoundingClientRect().top;
    for (const el of split.matches ? [nav] : [nav, ...texts]) {
      if (!el || k >= RECTS) continue;
      const b = el.getBoundingClientRect();
      if (b.bottom < top || b.top > top + height) continue;
      rects.set(
        [
          (b.left + b.width / 2 - width / 2) / half,
          -(b.top - top + b.height / 2 - half) / half,
          b.width / 2 / half,
          b.height / 2 / half,
        ],
        4 * k++
      );
    }
    for (; k < RECTS; k++) rects.set([9, 9, 0, 0], 4 * k);
  }

  function paint(at: number, dt: number, beamTime: number, intro: number) {
    if (!gl) return;
    readTexts();
    const climb = still.matches ? 0.6 : Math.min(1, Math.max(0, (at - 2.3) / 1.4));
    place[ROCKET * 4 + 1] = split.matches ? -0.24 + 0.12 * climb : -0.3 + 0.22 * climb;
    gl.viewport(0, 0, canvas!.width, canvas!.height);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(program);
    gl.uniform1f(uniforms.uStars, stars);
    gl.uniform1f(uniforms.uS, at);
    gl.uniform1f(uniforms.uT, clock);
    gl.uniform1f(uniforms.uTp, beamTime);
    gl.uniform1f(uniforms.uDt, dt);
    gl.uniform1f(uniforms.uAspect, width / height);
    gl.uniform1f(
      uniforms.uDotPx,
      dpr * (split.matches ? Math.max(0.95, Math.min(width / 390, 1.8)) : height / 1080)
    );
    gl.uniform1f(uniforms.uFall, fall);
    gl.uniform1f(uniforms.uPush, push);
    gl.uniform1f(uniforms.uIntro, intro);
    gl.uniform1f(uniforms.uGlobe, globe);
    gl.uniform1f(uniforms.uFly, fly);
    gl.uniform1f(uniforms.uMouseR, split.matches ? 0.2 : 0.15);
    gl.uniform2f(uniforms.uTilt, 0.34 + mouse.tiltY, mouse.tiltX);
    gl.uniform4fv(uniforms.uPlace, place);
    gl.uniform4f(uniforms.uMouse, mouse.x, mouse.y, mouse.on, 0);
    gl.uniform4fv(uniforms.uPulse, pulses);
    gl.uniform4fv(uniforms.uRect, rects);
    gl.uniform1i(uniforms.uLand, 0);
    gl.bindVertexArray(vaos[turnOver]);
    gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, states[1 - turnOver]);
    gl.beginTransformFeedback(gl.POINTS);
    gl.drawArrays(gl.POINTS, 0, pace.dots());
    gl.endTransformFeedback();
    gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, null);
    gl.bindVertexArray(null);
    turnOver = 1 - turnOver;
    stage.classList.add('dots-on');
  }

  function frame(now: number) {
    raf = requestAnimationFrame(frame);
    const ms = now - last;
    last = now;
    pace.frame(ms);
    const dt = Math.min(0.034, Math.max(0.001, ms / 1000));
    clock += dt;
    sinceStart += dt;

    const moved = (scrollY - lastScroll) / (height / 2);
    lastScroll = scrollY;
    push = easeTo(push, Math.max(-3, Math.min(3, (moved / dt) * 0.55)), dt, 9);
    makeShapes(4);
    const want = Math.min(shapeHere(), Math.max(0, made.length - 1));
    shapeSpeed += ((want - shape) * 60 - shapeSpeed * 15) * dt;
    shape = Math.min(SHAPES - 1, Math.max(0, shape + shapeSpeed * dt));
    fall += moved * 0.1 - dt * 0.16 * Math.max(0, 1 - Math.abs(shape - ROCKET) * 1.6);

    if (shape > 0.35 && shape < 2) globe += dt * 0.06;
    if (shape > 1.2 && shape < 3) fly += dt;

    mouse.x = easeTo(mouse.x, mouse.toX, dt, 16);
    mouse.y = easeTo(mouse.y, mouse.toY, dt, 16);
    mouse.on = easeTo(mouse.on, mouse.want, dt, mouse.want ? 7 : 2.5);
    const lean = mouse.want && !split.matches ? 1 : 0;
    mouse.tiltX = easeTo(mouse.tiltX, lean * mouse.toX * 0.07, dt, 1.6);
    mouse.tiltY = easeTo(mouse.tiltY, lean * -mouse.toY * 0.09, dt, 1.6);
    for (let k = 0; k < PULSES; k++) {
      if (pulses[k * 4 + 3] <= 0) continue;
      pulses[k * 4 + 2] += dt;
      if (pulses[k * 4 + 2] > PULSE_LIFE) pulses[k * 4 + 3] = 0;
    }
    /* The first beam runs fast, then time settles to normal with the S complete. */
    const beamTime =
      sinceStart - BEAM_LIFE + (BEAM_LIFE - BEAM_SETTLE) * (1 - Math.exp(-sinceStart / 0.95));
    paint(shape, dt, beamTime, Math.min(2, sinceStart / 1.8));
  }

  function stillPicture(force: boolean) {
    const at = Math.round(shapeHere());
    if (at === lastStill && !force) return;
    lastStill = at;
    paint(at, 0, 0, 2);
  }

  function run() {
    cancelAnimationFrame(raf);
    raf = 0;
    if (!gl || gl.isContextLost()) return;
    if (still.matches) {
      makeShapes(Infinity);
      mouse.on = mouse.want = mouse.tiltX = mouse.tiltY = 0;
      pulses.fill(0);
      push = 0;
      clock = 20;
      for (const state of states) {
        gl.bindBuffer(gl.ARRAY_BUFFER, state);
        gl.bufferData(gl.ARRAY_BUFFER, count * 16, gl.DYNAMIC_COPY);
      }
      gl.bindBuffer(gl.ARRAY_BUFFER, null);
      stillPicture(true);
    } else if (inView && !document.hidden) {
      last = performance.now();
      lastScroll = scrollY;
      raf = requestAnimationFrame(frame);
    }
  }

  function toStage(x: number, y: number): [number, number] {
    const b = canvas!.getBoundingClientRect();
    return [(x - b.left - width / 2) / (height / 2), -(y - b.top - height / 2) / (height / 2)];
  }
  function aim(x: number, y: number) {
    [mouse.toX, mouse.toY] = toStage(x, y);
    if (mouse.on < 0.03) {
      mouse.x = mouse.toX;
      mouse.y = mouse.toY;
    }
    mouse.want = 1;
  }
  function pulse(x: number, y: number) {
    if (still.matches) return;
    pulses.set([...toStage(x, y), 0, split.matches ? 0.55 : 1], nextPulse * 4);
    nextPulse = (nextPulse + 1) % PULSES;
  }
  const letGo = () => {
    mouse.want = 0;
  };

  function listen() {
    const passive = { passive: true };
    const mouseOnly = (act: (x: number, y: number) => void) => (e: PointerEvent) => {
      if (e.pointerType !== 'touch') act(e.clientX, e.clientY);
    };
    addEventListener('pointermove', mouseOnly(aim), passive);
    addEventListener('pointerdown', mouseOnly(pulse), passive);
    document.documentElement.addEventListener('pointerleave', letGo, passive);
    addEventListener('blur', letGo);

    /* Touch events keep coming while the page scrolls, pointer events do not. */
    let tap: { x: number; y: number; at: number } | null = null;
    addEventListener(
      'touchstart',
      (e) => {
        const { clientX: x, clientY: y } = e.touches[0];
        tap = { x, y, at: performance.now() };
        aim(x, y);
      },
      passive
    );
    addEventListener(
      'touchmove',
      (e) => {
        const { clientX: x, clientY: y } = e.touches[0];
        if (tap && Math.hypot(x - tap.x, y - tap.y) > 12) tap = null;
        aim(x, y);
      },
      passive
    );
    addEventListener(
      'touchend',
      () => {
        if (tap && performance.now() - tap.at < 500) pulse(tap.x, tap.y);
        letGo();
      },
      passive
    );
    addEventListener('touchcancel', letGo, passive);

    addEventListener(
      'scroll',
      () => {
        if (still.matches) stillPicture(false);
      },
      passive
    );
    new ResizeObserver(() => {
      measure();
      if (still.matches) stillPicture(true);
    }).observe(sky!);
    new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
      run();
    }).observe(sky!);
    document.addEventListener('visibilitychange', run);
    still.addEventListener('change', run);
    canvas!.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      cancelAnimationFrame(raf);
      stage.classList.remove('dots-on');
    });
    canvas!.addEventListener('webglcontextrestored', () => {
      start();
      run();
    });
  }

  measure();
  makeShapes(still.matches || shapeHere() > 0.1 ? Infinity : 0);
  while (!made.length) makeShapes(4);
  if (!start()) return;
  shape = shapeHere();
  if (shape > 0.5) sinceStart = 12;
  listen();
  run();
  document.fonts.ready.then(() => {
    if (still.matches) stillPicture(true);
  });
}
