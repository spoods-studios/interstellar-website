export const SHAPES = 5;
export const PULSES = 4;
export const RECTS = 2;

/* Lengths on the stage: 1 is half the window's height, y points up. */
export const VERT = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
layout(location=0) in vec4 state;
layout(location=1) in vec4 rnd;
layout(location=2) in vec4 a0;
layout(location=3) in vec4 a1;
layout(location=4) in vec4 a2;
layout(location=5) in vec4 a3;
layout(location=6) in vec4 a4;
uniform float uStars, uS, uT, uTp, uDt, uAspect, uDotPx, uFall, uPush, uMouseR, uIntro, uGlobe, uFly;
uniform vec2 uTilt;
uniform vec4 uPlace[${SHAPES}];
uniform vec4 uMouse, uPulse[${PULSES}], uRect[${RECTS}];
uniform sampler2D uLand;
out vec4 next;
out vec4 vCol;
out float vR;

const float PI = 3.14159265;
const vec3 WHITE = vec3(1.,.965,.902), PAPER = vec3(.949,.953,.961);
const vec3 YELLOW = vec3(1.,.788,.2), ORANGE = vec3(1.,.42,.173), RED = vec3(.753,.278,.169);
const vec3 ICE = vec3(.561,.816,1.), PALE = vec3(.875,.953,1.), DEEP = vec3(.047,.173,.31);
const vec3 EBLUE = vec3(.31,.553,1.), ECYAN = vec3(.498,.839,1.);

/* p place, c colour, r radius, a opacity, e 0 at the moment a stream dot starts again,
   wrapped true in that frame, g how easily it is pushed: solid bodies give way less than gas */
struct Dot { vec2 p; vec3 c; float r, a, e, g; bool wrapped; };

mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }
vec3 fire(float v) {
  vec3 c = mix(RED, ORANGE, smoothstep(.08, .12, v));
  c = mix(c, YELLOW, smoothstep(.34, .38, v));
  return mix(c, WHITE, smoothstep(.60, .64, v));
}
/* Land at the day's edge: night blue, then the last red light, then full colour. */
vec3 dusk(float nd, vec3 lit) {
  vec3 c = mix(ICE * .30, RED * .62, smoothstep(-.10, -.03, nd));
  return mix(c, lit, smoothstep(-.02, .07, nd));
}
vec2 lens(vec3 q, float k) { return q.xy / (1. - q.z * k); }

/* The beam points round like a lighthouse while every dot flies straight out.
   Together that is the spiral of the logo: turning rate = -(twist per length) * speed. */
Dot pulsar() {
  Dot o; o.e = 1.; o.g = 1.; o.wrapped = false;
  const float LIFE = 11., R0 = 62., R1 = 440., TWIST = 2.2 / 395.;
  float turn = -TWIST * (R1 - R0) / LIFE * uTp;
  float axis = radians(-172.) + turn;
  vec3 q;
  if (a0.w < 1.5) {
    float ph = fract(a0.x + uTp / LIFE);
    float R = mix(R0, R1, ph), wid = 30. + R * .16;
    float th = axis + R * TWIST + a0.w * PI + a0.y * wid / R;
    float v = exp(-a0.y * a0.y - .35 * a0.z * a0.z) * exp(-pow(R / 365., 9.)) * (.4 + .6 * exp(-R / 300.));
    float beat = (R - 60. - 150. * mod(uTp, 4.5)) / 34.;
    q = vec3(R * cos(th), R * sin(th), a0.z * wid * .8);
    o.c = fire(v);
    o.r = mix(1.7, 4.2, pow(v, .6)) * (1. + .3 * exp(-beat * beat));
    o.a = smoothstep(.012, .05, v) * smoothstep(0., .5, uTp + LIFE - ph * LIFE);
    o.e = smoothstep(0., .035, ph);
    o.wrapped = ph < uDt / LIFE;
  } else if (a0.w < 2.5) {
    vec3 n = a0.xyz;
    n.xy = rot(turn * 1.0) * n.xy;
    q = n * 58.; o.g = .22;
    float lit = clamp(.32 + .72 * dot(n, vec3(-.56, -.70, .30)), .05, 1.);
    o.c = mix(ICE, PALE, smoothstep(.43, .47, lit));
    o.r = mix(1.7, 4.2, pow(lit, .6));
    vec3 f = n; f.yz = rot(uTilt.x) * f.yz;
    o.a = smoothstep(.0, .15, f.z);
  } else {
    float loop = floor(a0.y), side = a0.z;
    float L0 = loop < .5 ? 150. : loop < 1.5 ? 235. : 340.;
    float th0 = asin(sqrt(58. / L0));
    float ph = fract(a0.x + uTp * .018);
    /* equal steps along the line: s(x) = (x sqrt(1+3x^2) + asinh(sqrt3 x)/sqrt3)/2, x = cos th */
    float x1 = cos(th0), full = .5 * (x1 * sqrt(1. + 3. * x1 * x1) + asinh(1.7320508 * x1) / 1.7320508);
    float want = full * (1. - 2. * ph), x = want * .75;
    for (int i = 0; i < 4; i++) x -= (.5 * (x * sqrt(1. + 3. * x * x) + asinh(1.7320508 * x) / 1.7320508) - want) / sqrt(1. + 3. * x * x);
    float th = acos(clamp(x, -1., 1.)), R = L0 * sin(th) * sin(th);
    q = vec3(R * cos(axis + side * th), R * sin(axis + side * th), 0.);
    o.c = ICE; o.r = 2.35;
    o.a = smoothstep(.04, .3, uIntro - R / 340. * .7) * .95;
    o.e = smoothstep(0., .04, ph) * smoothstep(1., .96, ph);
    o.wrapped = ph < uDt * .018;
  }
  q = vec3(q.x, -q.y, q.z) / 395.;
  q.yz = rot(-uTilt.x) * q.yz;
  q.xz = rot(uTilt.y) * q.xz;
  o.p = lens(q, .3);
  o.r *= .57 * (1. + q.z * .5);
  return o;
}

/* Kepler's equation; dots on the orbit are equal times apart, so they bunch up
   where the craft is slow. */
vec3 orbitAt(float M, out vec3 vel) {
  const float A = 1.74, E0 = .31;
  M = mod(M, 2. * PI);
  float E = M + E0 * sin(M);
  for (int i = 0; i < 4; i++) E -= (E - E0 * sin(E) - M) / (1. - E0 * cos(E));
  vec3 P = normalize(vec3(-.93, -.24, .28)), N = normalize(vec3(-.26, .84, -.14));
  N = normalize(N - P * dot(N, P));
  vec3 Q = cross(N, P);
  float b = A * sqrt(1. - E0 * E0);
  vel = -A * sin(E) * P + b * cos(E) * Q;
  return A * (cos(E) - E0) * P + b * sin(E) * Q;
}
float hiddenByGlobe(vec3 q) { return q.z > 0. ? 1. : smoothstep(.99, 1.03, length(q.xy)); }

const vec3 SUN = vec3(-.745, .348, .57);
Dot earth() {
  Dot o; o.e = 1.; o.g = 1.; o.wrapped = false;
  if (a1.w < 1.5) {
    o.g = .6;
    vec3 n = a1.xyz;
    n.xz = rot(-uGlobe) * n.xz;
    n.xy = rot(-.41) * n.xy;
    n.yz = rot(.22) * n.yz;
    float nd = dot(n, SUN), day = smoothstep(-.06, .10, nd);
    if (a1.w > .5) {
      vec3 c = mix(ORANGE, YELLOW, smoothstep(.14, .20, nd));
      c = mix(c, WHITE, smoothstep(.40, .48, nd));
      o.c = dusk(nd, c);
      o.r = mix(1.25, 2.5, day * (.55 + .45 * nd));
    } else {
      o.c = mix(DEEP * 1.5, ICE, day * (.35 + .65 * nd));
      o.r = mix(.85, 1.55, day);
    }
    o.p = lens(n, .12);
    o.r *= .55 + .45 * smoothstep(0., .6, n.z);
    o.a = smoothstep(.02, .16, n.z);
  } else if (a1.w < 2.5) {
    float lit = smoothstep(-.35, .75, dot(vec2(cos(a1.x), sin(a1.x)), normalize(SUN.xy)));
    o.p = vec2(cos(a1.x), sin(a1.x)) * (1.012 + a1.y);
    o.c = mix(EBLUE, ICE, exp(-a1.y * 40.));
    o.r = 1.15; o.a = lit * exp(-a1.y * 14.);
  } else {
    float rate = 2. * PI / 26., Mc = rate * uT + 1.1;
    vec3 vel;
    if (a1.w < 3.5) {
      vec3 q = orbitAt(Mc - a1.x * 2. * PI, vel);
      float near = exp(-a1.x * 3.2);
      o.p = lens(q, .12);
      o.c = a1.x < .16 ? mix(YELLOW, ORANGE, a1.x / .16) : mix(ORANGE, ICE, smoothstep(.16, .34, a1.x));
      o.r = 1.15 + 1.5 * near;
      o.a = hiddenByGlobe(q) * (.45 + .55 * near);
    } else {
      vec3 q = orbitAt(Mc, vel);
      vec2 dir = normalize(vel.xy);
      o.p = lens(q, .12) + (dir * a1.y + vec2(-dir.y, dir.x) * a1.x) * .085;
      o.c = a1.z > .5 ? PAPER : YELLOW;
      o.r = 1.3; o.a = hiddenByGlobe(q);
    }
  }
  return o;
}

/* The dots let go and only a few stay, as faint stars. */
Dot drift() {
  Dot o;
  o.e = 1.;
  o.g = 1.;
  o.wrapped = false;
  o.p = vec2((2. * rnd.x - 1.) * uAspect, 2. * rnd.y - 1.) * 1.1;
  o.c = mix(PAPER, ICE, rnd.z);
  o.r = 1.;
  o.a = step(.95, fract(rnd.z * 7.)) * .5;
  return o;
}

/* Low over the ground, looking along the flight: a real sphere seen from 0.10 radii up. */
Dot flyover() {
  Dot o; o.e = 1.; o.g = 1.; o.wrapped = false;
  const float H = .035, FAR = .2612, NEAR = .025, LIFE = 36., F = 1.12, PITCH = .02;
  const vec3 L = vec3(-.50, .864, -.045);
  vec3 P;
  if (a2.w < .5) {
    float ph = fract(a2.x + uFly / LIFE);
    float al = mix(FAR, NEAR, ph), be = a2.y * abs(a2.y) * .22 + a2.y * .26;
    float track = al + (FAR - NEAR) / LIFE * uFly;
    P = vec3(sin(be), cos(be) * sin(al), cos(be) * cos(al));
    /* over the Atlantic towards Gibraltar and along the Mediterranean */
    vec3 A = normalize(vec3(.778, -.314, .545)), east = normalize(vec3(-A.y, A.x, 0.));
    vec3 B = normalize(cross(A, east) * .22 + east);
    vec3 C = cross(B, A);
    vec3 g = cos(be) * (cos(track) * A + sin(track) * B) + sin(be) * C;
    float land = textureLod(uLand, vec2(atan(g.y, g.x) / (2. * PI) + .5, .5 - asin(clamp(g.z, -1., 1.)) / PI), 0.).r;
    float nd = dot(P, L), day = smoothstep(-.05, .11, nd);
    vec3 warm = mix(ORANGE, YELLOW, smoothstep(.09, .14, nd));
    warm = mix(warm, WHITE, smoothstep(.17, .22, nd));
    o.c = land > .5 ? dusk(nd + .02, warm) : mix(DEEP * 1.7, ICE * .85, day);
    float dist = length(P - vec3(0., 0., 1. + H));
    o.r = (land > .5 ? mix(1.7, 2.7, day) : 1.25) * clamp(.17 / dist, .5, 2.);
    o.a = 1.;
    o.e = smoothstep(0., .03, ph);
    o.wrapped = ph < uDt / LIFE;
  } else {
    P = vec3(sin(FAR) * sin(a2.x), sin(FAR) * cos(a2.x), cos(FAR)) * (1. + a2.y);
    float lit = smoothstep(-.06, .26, dot(P, L));
    float up = a2.y / .0062;
    o.c = mix(mix(WHITE, ICE, smoothstep(.0, .5, up)), EBLUE, smoothstep(.6, 2.2, up));
    o.r = mix(1.5, .9, clamp(up * .5, 0., 1.));
    o.a = (.18 + .82 * lit) * exp(-up * .75);
  }
  vec3 rel = P - vec3(0., 0., 1. + H);
  vec3 f = vec3(0., cos(PITCH), -sin(PITCH)), u = vec3(0., sin(PITCH), cos(PITCH));
  float z = dot(rel, f);
  o.p = vec2(rel.x, dot(rel, u)) / z * F;
  return o;
}

/* A rocket of three stages after the Saturn V's proportions, on gas that spreads,
   slows and rolls up as it leaves the bells. */
Dot rocket() {
  Dot o; o.e = 1.; o.g = 1.; o.wrapped = false;
  const float M = 1.18 / 110.6;
  if (a3.w < 9.5) {
    o.g = .25;
    vec3 q = a3.xyz;
    q.xz = rot(uT * .12) * q.xz;
    vec2 n = normalize(q.xz + 1e-5);
    float lit = clamp(.42 + .62 * dot(n, vec2(-.72, .69)), .0, 1.);
    float glow = exp(-max(a3.y, 0.) / 9.);
    if (a3.w < .5) { o.c = mix(ICE * .55, WHITE, smoothstep(.25, .6, lit)); o.r = mix(1.05, 1.75, lit); }
    else if (a3.w < 1.5) { o.c = ICE * .42; o.r = 1.0; }
    else { o.c = mix(YELLOW, ORANGE, .5); o.r = 1.35; }
    o.c = mix(o.c, ORANGE, glow * .7);
    o.p = q.xy * M;
    o.a = a3.w > 2.5 ? 1. : smoothstep(-.05, .2, n.y);
  } else {
    const float LIFE = 5.2;
    float ph = fract(a3.x + uT / LIFE), born = uT - ph * LIFE;
    float d = 1.75 * (ph * 1.35 - .35 * ph * ph);
    vec2 k = a3.yz;
    float rr = dot(k, k);
    float wide = .034 + .15 * d + .10 * d * d;
    float eddy = (.012 + .11 * d) * smoothstep(.05, .7, d);
    vec2 roll = vec2(sin(born * 2.3 + k.y * 2.4) + .6 * sin(born * 5.1 + k.x * 3.7 + 1.),
                     cos(born * 2.9 + k.x * 2.8) + .6 * cos(born * 4.3 + k.y * 3.1));
    o.p = vec2(k.x * wide, -4.6 * M - d) + roll * eddy * vec2(.75, .8);
    float v = exp(-1.7 * rr) * (1.12 - .74 * d);
    o.c = fire(clamp(v, 0., 1.));
    o.r = mix(1.5, 2.9, clamp(v, 0., 1.)) * (.8 + .32 * d);
    o.a = smoothstep(1.75, 1.05, d);
    o.e = smoothstep(0., .012, ph);
    o.wrapped = ph < uDt / LIFE;
  }
  o.p = rot(-.07) * o.p;
  return o;
}

/* Thin disk round a Schwarzschild hole, light bent after Beloborodov (2002), as in the logo.
   Each dot runs at its own Kepler rate. */
Dot hole() {
  Dot o; o.e = 1.; o.g = 1.; o.wrapped = false;
  const float INC = 1.3788;
  if (a4.w < .5) {
    float r = a4.x, ph = a4.y + 5.6 * uT * pow(r, -1.5);
    float cpsi = sin(INC) * cos(ph), u = 1. - 2. / r;
    float ca = 1. - (1. - cpsi) * u, sa = sqrt(max(0., 1. - ca * ca));
    float b = r * sa / sqrt(u);
    vec2 dir = vec2(sin(ph), cos(ph) * cos(INC));
    dir /= length(dir) + 1e-6;
    float g = sqrt(1. - 3. / r) / (1. + pow(r, -1.5) * b * dir.x * sin(INC));
    float I = pow(r, -2.) * (1. - .98 * sqrt(6. / r)) * g * g * g * g;
    float v = pow(clamp(I / .0060, 0., 1.), .7);
    o.p = b * vec2(dir.x, -dir.y) / 22.;
    vec3 c = mix(ORANGE, YELLOW, smoothstep(.73, .75, g));
    c = mix(c, WHITE, smoothstep(.85, .87, g));
    c = mix(c, PALE, smoothstep(.97, .99, g));
    c = mix(c, ECYAN, smoothstep(1.11, 1.13, g));
    o.c = mix(c, EBLUE, smoothstep(1.11, 1.13, g) * smoothstep(.62, .5, v) * smoothstep(9., 12., r));
    o.r = mix(.85, 2.5, v) * smoothstep(21.6, 19., r);
    o.a = 1.;
  } else {
    float th = a4.y - uT * .10;
    o.p = vec2(cos(th), sin(th)) * (5.25 + a4.x) / 22.;
    o.c = ORANGE; o.r = 1.9; o.a = 1.;
  }
  return o;
}

Dot shapeOf(int i) {
  if (i == 0) return pulsar();
  if (i == 1) return earth();
  if (i == 2 && uStars > .5) return drift();
  if (i == 2) return flyover();
  if (i == 3) return rocket();
  return hole();
}

Dot starField() {
  Dot o; o.e = 1.; o.g = 1.; o.wrapped = false;
  float depth = .3 + .7 * rnd.y;
  float y = mod(a0.y + uFall * depth + 1.1, 2.2) - 1.1;
  o.p = vec2(a0.x * uAspect * 1.05, y);
  o.c = mix(PAPER, rnd.z > .5 ? ICE : YELLOW, .45);
  o.r = .55 + .75 * rnd.y * rnd.y;
  o.a = .30 + .45 * rnd.y;
  vec4 globe = uPlace[1];
  float onEarth = 1. - min(1., abs(uS - 1.) * 2.2), onHole = 1. - min(1., abs(uS - 4.) * 2.2);
  o.a *= 1. - onEarth * step(length(o.p - globe.xy), globe.z);
  o.a *= 1. - onHole * step(length(o.p - uPlace[4].xy), uPlace[4].z * .24);
  float low = uStars > .5 ? 0. : 1. - min(1., abs(uS - 2.) * 2.2);
  o.a *= 1. - low * step(o.p.y, -.27 - .09 * o.p.x * o.p.x);
  return o;
}

/* When a dot leaves for the next shape, 0 first and 1 last: the beams from their tips, the
   globe from below, the ground from the launch site outwards, the rocket from its plume. */
float leaves(int i, vec2 p) {
  if (i == 0) return 1. - min(1., length(p) / 1.02);
  if (i == 1) return clamp((p.y + 1.) * .5, 0., 1.);
  if (i == 2) return clamp(length(p - vec2(uPlace[3].x, -.8)) / 2.3, 0., 1.);
  return clamp((p.y + 1.1) / 2.2, 0., 1.);
}

void main() {
  int i = int(floor(min(uS, float(${SHAPES} - 1) - .0001)));
  float f = clamp(uS - float(i), 0., 1.);
  bool sky = rnd.w > .5;
  Dot o;
  if (sky) o = starField();
  else {
    vec4 pa = uPlace[i], pb = uPlace[i + 1];
    Dot A = shapeOf(i);
    float m = smoothstep(0., 1., clamp((f - leaves(i, A.p) * .54 - rnd.x * .07) / .39, 0., 1.));
    if (m <= 0.) { o = A; o.p = pa.xy + o.p * pa.z; o.r *= pa.w; }
    else if (m >= 1.) { o = shapeOf(i + 1); o.p = pb.xy + o.p * pb.z; o.r *= pb.w; }
    else {
      Dot B = shapeOf(i + 1);
      vec2 qa = A.p * pa.z, qb = B.p * pb.z;
      float sa = 1.0 / (.45 + dot(qa, qa)), sb = 1.0 / (.45 + dot(qb, qb));
      qa = rot(-sa * m) * qa;
      qb = rot(sb * (1. - m)) * qb;
      float arc = sin(PI * m);
      o.p = mix(pa.xy, pb.xy, m) + mix(qa, qb, m) * (1. + .30 * arc);
      o.c = mix(A.c, B.c, smoothstep(.25, .75, m));
      o.r = mix(A.r * pa.w, B.r * pb.w, m);
      o.g = mix(A.g, B.g, m);
      o.a = mix(A.a, B.a, m);
      o.e = mix(A.e, 1., smoothstep(.75, 1., m)) * mix(1., B.e, smoothstep(0., .25, m));
      o.wrapped = A.wrapped || B.wrapped;
    }
  }

  vec2 d = state.xy, v = state.zw;
  if (o.wrapped) { d = vec2(0.); v = vec2(0.); }
  if (uDt > 0.) {
    vec2 rel = o.p + d - uMouse.xy;
    float r = length(rel) + 1e-4;
    vec2 dir = rel / r, across = vec2(-dir.y, dir.x);
    float R = uMouseR * (.55 + .75 * rnd.y);
    float reach = r / (uMouseR * 1.75);
    float light = o.g * (.45 + .55 * rnd.x);
    float near = uMouse.z * exp(-reach * reach * reach);
    float hold = 1. - .72 * near * light;
    vec2 F = -5.2 * hold * d;
    F += dir * near * light * (R - r) * (r < R ? 62. : 7.);
    F += across * near * light * 3.1 * (.6 + .8 * rnd.z);
    for (int k = 0; k < ${PULSES}; k++) {
      if (uPulse[k].w <= 0.) continue;
      vec2 pr = o.p + d - uPulse[k].xy;
      float l = length(pr) + 1e-4, age = uPulse[k].z;
      float shell = (l - .95 * age) / .075;
      F += pr / l * exp(-shell * shell) * 13. * uPulse[k].w * exp(-1.9 * age) * o.g * (.35 + .9 * rnd.z);
    }
    F.y += uPush * (.3 + rnd.z);
    v += F * uDt;
    v = rot(1.5 * uDt) * v;
    v *= exp(-mix(2.7, 3.6, near) * uDt);
    float sp = length(v);
    if (sp > 3.) v *= 3. / sp;
    d += v * uDt;
  }
  next = vec4(d, v);

  float hot = smoothstep(.22, 1.3, length(v));
  vec3 col = mix(o.c, WHITE, hot * .65);
  float rad = o.r * o.e * (1. + .35 * hot);
  vec2 p = o.p + d;
  float a = o.a * smoothstep(0., .3, o.e);
  /* behind text dots shrink and dim, so the words keep their contrast */
  for (int k = 0; k < ${RECTS}; k++) {
    vec2 q = abs(p - uRect[k].xy) - uRect[k].zw;
    float out_ = length(max(q, 0.));
    float clear = smoothstep(.0, .10, out_);
    a *= mix(.09, 1., clear); rad *= mix(.5, 1., clear);
  }
  vR = max(rad * uDotPx, .5);
  vCol = vec4(col, a);
  gl_Position = a < .004 ? vec4(3., 3., 0., 1.) : vec4(p.x / uAspect, p.y, 0., 1.);
  gl_PointSize = 2. * vR + 2.;
}`;

export const FRAG = `#version 300 es
precision highp float;
in vec4 vCol;
in float vR;
out vec4 o;
void main() {
  float l = length(gl_PointCoord - .5) * (2. * vR + 2.);
  float a = vCol.a * clamp(vR + .5 - l, 0., 1.);
  if (a < .004) discard;
  o = vec4(vCol.rgb * a, a);
}`;
