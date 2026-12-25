/**
 * An araliya (temple flower) branch that grows across the opening photo.
 *
 * The limbs, bark, moss, drawn-in wire and pointer dust are adapted from "Sylva" in ThreeUI Community:
 * https://github.com/MengTo/threeui
 *
 * MIT License. Copyright (c) 2026 Meng To
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy of this software and
 * associated documentation files (the "Software"), to deal in the Software without restriction, including
 * without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the
 * following conditions: The above copyright notice and this permission notice shall be included in all
 * copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT
 * LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO
 * EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER
 * IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR
 * THE USE OR OTHER DEALINGS IN THE SOFTWARE.
 */
import * as THREE from 'three';

const TAU = Math.PI * 2;
const UP = new THREE.Vector3(0, 1, 0);
/** At this distance one world unit is one CSS pixel on the plane the branch stands in. */
const DIST = 1400;
/** How far the branch reaches to the left of the corner it grows from, in its own units. */
const REACH = 9;
/** The branch hangs this many pixels down, clear of the site header. */
const DROP = 58;
/** Seconds for the gold thread to run the length of the branch. */
const GROW = 3.4;

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const smooth = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/** The same branch grows on every visit. */
function seeded(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash2(x: number, y: number) {
  let n = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}
function noise(x: number, y: number) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy);
  const c = hash2(ix, iy + 1);
  const t = a + (hash2(ix + 1, iy) - a) * ux;
  return t + (c + (hash2(ix + 1, iy + 1) - c) * ux - t) * uy;
}
function fbm(x: number, y: number) {
  let sum = 0;
  let amp = 0.5;
  for (let i = 0; i < 4; i++) {
    sum += amp * noise(x, y);
    [x, y] = [(0.8 * x + 0.6 * y) * 2.07 + 3.1, (-0.6 * x + 0.8 * y) * 2.07 - 1.7];
    amp *= 0.5;
  }
  return sum / 0.9375;
}

/* ---------------------------------------------------------------- limbs */

interface Limb {
  curve: THREE.CatmullRomCurve3;
  segs: number;
  radial: number;
  radius: (t: number) => number;
  frames: { points: THREE.Vector3[]; normals: THREE.Vector3[]; binormals: THREE.Vector3[]; tangents: THREE.Vector3[] };
}

/** Araliya limbs are thick, knuckled and end bluntly, so the radius closes over a rounded tip. */
function makeLimb(points: [number, number, number][], from: number, to: number, segs: number, radial: number): Limb {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)), false, 'centripetal', 0.5);
  const frenet = curve.computeFrenetFrames(segs);
  const cap = (to * 1.1) / curve.getLength();
  return {
    curve,
    segs,
    radial,
    radius: (t) => {
      const knots = 1 + 0.055 * Math.sin(t * 23 + 1.3) + 0.03 * Math.sin(t * 57 + 0.4);
      const tip = t > 1 - cap ? Math.sqrt(Math.max(0.0004, 1 - ((t - 1 + cap) / cap) ** 2)) : 1;
      return (from + (to - from) * t) * knots * tip;
    },
    frames: { ...frenet, points: Array.from({ length: segs + 1 }, (_, i) => curve.getPointAt(i / segs)) },
  };
}

const LIMBS: { points: [number, number, number][]; from: number; to: number }[] = [
  // The main limb, in from the top right corner.
  { points: [[1.6, 0.3, -0.5], [0, -0.75, -0.1], [-1.5, -1.3, 0.2], [-2.9, -1.35, 0.1], [-4.2, -1.85, -0.15], [-5.5, -1.95, 0.1], [-6.7, -2.5, 0.3], [-7.7, -2.55, 0.25]], from: 0.4, to: 0.15 },
  // Side limbs. Each leaves from a point on the main one.
  { points: [[-1.2, -1.2, 0.2], [-1.75, -1.95, 0.55], [-2.35, -2.5, 0.7], [-2.6, -3.15, 0.75]], from: 0.24, to: 0.14 },
  { points: [[-2.35, -2.5, 0.7], [-2.95, -2.7, 0.85], [-3.5, -2.72, 0.9]], from: 0.17, to: 0.12 },
  { points: [[-3.9, -1.72, -0.1], [-4.35, -2.4, 0.3], [-4.95, -2.95, 0.55], [-5.15, -3.4, 0.6]], from: 0.2, to: 0.12 },
  { points: [[-3.2, -1.42, 0.05], [-3.8, -0.95, -0.35], [-4.5, -0.75, -0.6]], from: 0.18, to: 0.11 },
  { points: [[-5.6, -2, 0.1], [-6.2, -1.6, -0.15], [-6.75, -1.1, -0.3]], from: 0.16, to: 0.11 },
  { points: [[-0.1, -0.8, -0.1], [-0.55, -1.9, 0.45], [-0.75, -2.8, 0.6]], from: 0.22, to: 0.14 },
];

interface Shell {
  pos: number[];
  nor: number[];
  info: number[];
  idx: number[];
  thread: number[];
  moss: { off: number[]; nrm: number[]; rnd: number[] };
}

/** How mossy a point is: the upper side, with a frayed edge and bald patches. */
function mossAt(p: THREE.Vector3, n: THREE.Vector3) {
  const fray = fbm(p.x * 2.3 + 4.4, p.z * 2.3 - p.y * 1.9) - 0.5;
  const patch = fbm(p.x * 0.9 + 9.3, p.z * 0.9 + p.y * 0.8);
  return smooth(0.3, 0.85, n.y + n.z * 0.1 + fray * 0.8) * smooth(0.34, 0.62, patch);
}

function buildShell(limbs: Limb[], blades: number, rand: () => number): Shell {
  const out: Shell = { pos: [], nor: [], info: [], idx: [], thread: [], moss: { off: [], nrm: [], rnd: [] } };
  const total = limbs.reduce((sum, l) => sum + l.curve.getLength(), 0);
  const [n, p, du, dv, a, b] = Array.from({ length: 6 }, () => new THREE.Vector3());
  for (const limb of limbs) {
    const { segs: S, radial: R } = limb;
    const length = limb.curve.getLength();
    const base = out.pos.length / 3;
    const grid: THREE.Vector3[] = [];
    const caps: number[] = [];
    for (let i = 0; i <= S; i++) {
      const r = limb.radius(i / S);
      for (let j = 0; j <= R; j++) {
        const th = ((j % R) / R) * TAU;
        n!.copy(limb.frames.normals[i]!).multiplyScalar(Math.cos(th)).addScaledVector(limb.frames.binormals[i]!, Math.sin(th));
        p!.copy(limb.frames.points[i]!).addScaledVector(n!, r);
        const cap = mossAt(p!, n!) * smooth(1, 0.75, i / S);
        grid.push(p!.clone().addScaledVector(n!, r * (0.34 * cap + 0.12 * (fbm(p!.x * 5, p!.y * 5 + p!.z * 3) - 0.5))));
        caps.push(cap);
      }
    }
    const at = (i: number, j: number) => grid[Math.min(S, Math.max(0, i)) * (R + 1) + ((j + R) % R)]!;
    for (let i = 0; i <= S; i++) {
      for (let j = 0; j <= R; j++) {
        // Lit from the finished surface, not from the tube, so knots and moss catch the light.
        du!.subVectors(at(i + 1, j), at(i - 1, j));
        dv!.subVectors(at(i, j + 1), at(i, j - 1));
        n!.crossVectors(du!, dv!).normalize();
        a!.subVectors(at(i, j), limb.frames.points[i]!);
        if (n!.dot(a!) < 0) n!.negate();
        const g = at(i, j);
        out.pos.push(g.x, g.y, g.z);
        out.nor.push(n!.x, n!.y, n!.z);
        out.info.push(1 - Math.abs(2 * (j / R) - 1), (i / S) * length * 2.6, caps[i * (R + 1) + j]!);
      }
    }
    for (let i = 0; i < S; i++) {
      for (let j = 0; j < R; j++) {
        const q = base + i * (R + 1) + j;
        out.idx.push(q, q + R + 1, q + 1, q + R + 1, q + R + 2, q + 1);
      }
    }
    // The gold thread: rings around the limb and a few lines along it.
    const line = (from: THREE.Vector3, to: THREE.Vector3) => out.thread.push(from.x, from.y, from.z, to.x, to.y, to.z);
    for (let i = 0; i <= S; i += 3) for (let j = 0; j < R; j++) line(at(i, j), at(i, j + 1));
    for (let j = 0; j < R; j += 3) for (let i = 0; i < S; i++) line(at(i, j), at(i + 1, j));

    for (let k = 0, want = Math.round((blades * length) / total); k < want; k++) {
      const i = Math.floor(rand() * S);
      const j = Math.floor(rand() * R);
      const cap = caps[i * (R + 1) + j]!;
      if (cap < 0.12 || rand() > cap) continue;
      const u = rand();
      const v = rand();
      a!.copy(at(i, j)).lerp(at(i, j + 1), u);
      b!.copy(at(i + 1, j)).lerp(at(i + 1, j + 1), u);
      a!.lerp(b!, v);
      const q = (base + i * (R + 1) + j) * 3;
      out.moss.off.push(a!.x, a!.y, a!.z);
      out.moss.nrm.push(out.nor[q]!, out.nor[q + 1]!, out.nor[q + 2]!);
      out.moss.rnd.push(rand() * TAU, (0.035 + 0.05 * rand()) * (0.5 + 0.6 * cap) * (rand() < 0.06 ? 1.6 : 1), rand() - 0.5, rand());
    }
  }
  return out;
}

/* -------------------------------------------------------------- shaders */

const COMMON = /* glsl */ `
uniform float uTime;
uniform vec2 uBend;
/* The whole branch gives, most at its tip. swayed() below is the same sum for the page. */
vec3 sway(vec3 p){
  float w = clamp(-p.x / ${REACH.toFixed(1)}, 0.0, 1.2); w *= w;
  p.y += (sin(uTime * 0.72 + p.x * 0.32) * 0.045 + uBend.y) * w;
  p.x += uBend.x * w * 0.35;
  p.z += (sin(uTime * 0.51 + p.x * 0.4) * 0.05 + uBend.x * 0.5) * w;
  return p;
}
vec3 turn(vec4 q, vec3 v){ return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
`;
/** Warm lamps from the poruwa below, dusk from the sky. */
const LIGHT = /* glsl */ `
const vec3 KEY = vec3(-0.41, 0.33, 0.85);
const vec3 LAMP = vec3(-0.45, -0.80, 0.40);
vec3 lit(vec3 N, vec3 c, float ao){
  float k = max(dot(N, KEY) * 0.75 + 0.25, 0.0);
  float l = max(dot(N, LAMP) * 0.7 + 0.3, 0.0);
  return c * (vec3(0.98, 0.86, 0.80) * k + vec3(0.62, 0.36, 0.15) * l + vec3(0.17, 0.14, 0.21)) * ao;
}
`;
/** Behind the growing edge the branch is solid; ahead of it there is nothing yet. */
const GROWN = /* glsl */ `
uniform vec3 uFrom;
uniform float uGrown;
bool ungrown(vec3 w){
  return distance(w, uFrom) > uGrown - 150.0 + sin(w.y * 0.05 + w.x * 0.03) * 16.0;
}
`;
const NOISE = /* glsl */ `
vec2 hash22(vec2 p){ p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3))); return -1.0 + 2.0 * fract(sin(p) * 43758.5453123); }
float gnoise(vec2 p){
  vec2 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f);
  return mix(mix(dot(hash22(i), f), dot(hash22(i + vec2(1,0)), f - vec2(1,0)), u.x),
             mix(dot(hash22(i + vec2(0,1)), f - vec2(0,1)), dot(hash22(i + vec2(1,1)), f - vec2(1,1)), u.x), u.y);
}
const mat2 ROT = mat2(0.80, 0.60, -0.60, 0.80);
float gfbm(vec2 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++){ s += a * gnoise(p); p = ROT * p * 2.03; a *= 0.5; } return s; }
float ridged(vec2 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++){ s += a * (1.0 - abs(gnoise(p) * 2.0)); p = ROT * p * 2.11; a *= 0.5; } return s; }
`;

const BARK_VERT = /* glsl */ `${COMMON}
attribute vec3 aInfo;
varying vec3 vN, vW, vInfo;
void main(){
  vInfo = aInfo;
  vN = normalize(normalMatrix * normal);
  vec4 w = modelMatrix * vec4(sway(position), 1.0);
  vW = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
const BARK_FRAG = /* glsl */ `${NOISE}${LIGHT}${GROWN}
varying vec3 vN, vW, vInfo;
vec2 grainAt(vec2 uv){ return vec2(uv.x * 4.2, uv.y * 1.15); }
float height(vec2 uv){
  vec2 q = grainAt(uv);
  vec2 p = q + vec2(gfbm(q * 0.5), gfbm(q * 0.5 + 9.1)) * 0.6;
  return (ridged(p) - 0.5) * 1.6 - smoothstep(0.30, 0.86, ridged(p * 1.9 + 4.0)) * 0.42 + gfbm(p * 5.5) * 0.12;
}
void main(){
  if (ungrown(vW)) discard;
  float moss = smoothstep(0.08, 0.5, vInfo.z);
  float h = height(vInfo.xy);
  vec3 N = normalize(vN);
  vec3 dx = dFdx(vW), dy = dFdy(vW);
  float k = mix(3.0, 1.2, moss);
  vec3 r1 = cross(dy, N), r2 = cross(N, dx);
  float det = dot(dx, r1);
  N = normalize(abs(det) * N - sign(det) * (dFdx(h) * k * r1 + dFdy(h) * k * r2));
  vec2 q = grainAt(vInfo.xy);
  float grain = gfbm(q * 1.25) * 0.5 + 0.5;
  float mottle = gfbm(q * 0.28 + 21.0) * 0.5 + 0.5;
  /* Araliya bark: silver grey, with old leaf scars across it. */
  vec3 wood = mix(mix(vec3(0.115, 0.080, 0.058), vec3(0.46, 0.35, 0.26), grain), mix(vec3(0.080, 0.050, 0.034), vec3(0.30, 0.20, 0.13), grain), mottle * 0.8);
  wood *= 1.0 - 0.38 * smoothstep(0.34, 0.9, ridged(q * 1.9 + 4.0));
  wood *= 1.0 - 0.28 * smoothstep(0.82, 0.98, sin(vInfo.y * 5.2 + gnoise(vInfo.xy * 3.0) * 1.6));
  vec3 green = mix(vec3(0.045, 0.046, 0.014), vec3(0.15, 0.15, 0.045), gfbm(vW.xy * 0.05) * 0.5 + 0.5);
  float edge = smoothstep(0.0, 0.16, vInfo.z) * (1.0 - smoothstep(0.16, 0.6, vInfo.z));
  vec3 c = mix(wood, green, moss) * (1.0 - 0.4 * edge);
  gl_FragColor = vec4(lit(N, c, mix(0.45, 1.05, smoothstep(-0.4, 0.62, h))), 1.0);
  #include <colorspace_fragment>
}`;

const MOSS_VERT = /* glsl */ `${COMMON}
attribute vec3 aOff, aNrm;
attribute vec4 aRnd;
uniform vec3 uHand;
varying float vT, vTone;
varying vec3 vN, vW;
void main(){
  float t = uv.y; vT = t; vTone = aRnd.w;
  vec3 ref = abs(aNrm.y) < 0.95 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
  vec3 T = normalize(cross(aNrm, ref)), B = cross(aNrm, T);
  float c = cos(aRnd.x), s = sin(aRnd.x);
  vec3 p = aOff + aNrm * (t * aRnd.y) + (T * c + B * s) * (position.x * aRnd.y * 0.6) + (B * c - T * s) * (aRnd.z * 0.8 * aRnd.y * t * t);
  vec3 away = aOff - uHand;
  float near = smoothstep(1.1, 0.0, length(away * vec3(1.0, 1.0, 0.3))); near *= near;
  p += normalize(away - aNrm * dot(away, aNrm) + 1e-4) * near * t * t * aRnd.y * 2.2;
  vN = normalize(normalMatrix * aNrm);
  vec4 w = modelMatrix * vec4(sway(p), 1.0);
  vW = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
const MOSS_FRAG = /* glsl */ `${LIGHT}${GROWN}
varying float vT, vTone;
varying vec3 vN, vW;
void main(){
  if (ungrown(vW)) discard;
  vec3 c = mix(vec3(0.030, 0.032, 0.010), vec3(0.20, 0.205, 0.060), vT * (0.45 + 0.55 * vTone));
  gl_FragColor = vec4(lit(normalize(vN), c, mix(0.5, 1.1, vT)), 1.0);
  #include <colorspace_fragment>
}`;

const THREAD_VERT = /* glsl */ `${COMMON}
varying vec3 vW;
void main(){ vec4 w = modelMatrix * vec4(sway(position), 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
const THREAD_FRAG = /* glsl */ `
uniform vec3 uFrom;
uniform float uGrown, uThread, uTime;
varying vec3 vW;
void main(){
  float d = distance(vW, uFrom);
  float rim = exp(-pow((d - uGrown) / 46.0, 2.0));
  float trail = smoothstep(uGrown, uGrown - 260.0, d);
  float a = (rim * 1.5 + trail * 0.30) * uThread * (0.7 + 0.3 * sin(d * 0.09 - uTime * 7.0));
  if (d > uGrown + 90.0 || a < 0.004) discard;
  gl_FragColor = vec4(mix(vec3(0.95, 0.62, 0.20), vec3(1.0, 0.93, 0.72), rim), clamp(a, 0.0, 1.0));
}`;

/** One araliya petal, from furled in the bud to laid open. The five overlap like a pinwheel. */
const PETAL = /* glsl */ `
vec3 petal(float u, float v, float turnBy, float open){
  float m = mix(mix(1.50, 0.50, open), mix(1.52, -0.12, open), v * 0.55);
  float w = v < 0.6 ? mix(0.07, 0.40, sin(v / 0.6 * 1.5708)) : 0.40 * sqrt(max(0.0, 1.0 - pow((v - 0.6) / 0.4, 2.0)));
  w *= mix(0.42, 1.0, open);
  float a = turnBy + (1.0 - open) * v * 1.6 + u * u * 0.05;
  vec3 r = vec3(cos(a), 0.0, sin(a)), t = vec3(-sin(a), 0.0, cos(a));
  return r * (0.045 + v * cos(m)) + t * (u * w) + vec3(0.0, v * sin(m) + u * 0.13 * v * open - u * u * 0.05 * v, 0.0);
}`;
const FLOWER_VERT = /* glsl */ `${COMMON}${PETAL}
attribute float aTurn, iOpen, iGrow, iDepth;
attribute vec3 iPos;
attribute vec4 iQuat;
attribute vec2 iRnd;
varying vec2 vUv;
varying vec3 vN, vW;
varying float vSeed, vDepth;
void main(){
  vUv = position.xy; vSeed = iRnd.y; vDepth = iDepth;
  float open = clamp(iOpen + sin(uTime * 0.9 + iRnd.y * 40.0) * 0.025, 0.0, 1.0);
  vec3 p = petal(position.x, position.y, aTurn, open);
  vec3 pu = petal(position.x + 0.05, position.y, aTurn, open);
  vec3 pv = petal(position.x, position.y - 0.05, aTurn, open);
  vec3 n = normalize(cross(p - pv, pu - p) + vec3(0.0, 1e-5, 0.0));
  float size = iRnd.x * iGrow;
  vN = normalize(normalMatrix * turn(iQuat, n));
  vec4 w = modelMatrix * vec4(sway(iPos) + turn(iQuat, p * size), 1.0);
  vW = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
const FLOWER_FRAG = /* glsl */ `${LIGHT}
varying vec2 vUv;
varying vec3 vN, vW;
varying float vSeed, vDepth;
void main(){
  vec3 V = normalize(cameraPosition - vW);
  vec3 N = normalize(vN);
  float back = step(dot(N, V), 0.0);
  if (back > 0.5) N = -N;
  float v = vUv.y;
  vec3 c = mix(vec3(0.93, 0.36, 0.015), vec3(0.98, 0.70, 0.14), smoothstep(0.02, 0.26, v));
  c = mix(c, vec3(0.97, 0.91, 0.82), smoothstep(0.20, 0.56, v + 0.06 * abs(vUv.x)));
  /* A blush on the outside of some of them, as on the real flower. */
  c = mix(c, vec3(0.90, 0.46, 0.44), (0.12 + 0.5 * back) * smoothstep(0.35, 1.0, abs(vUv.x)) * smoothstep(0.35, 0.8, v) * vSeed);
  c *= 0.95 + 0.05 * sin(vUv.x * 26.0) * (1.0 - v);
  vec3 l = lit(N, c, mix(0.5, 0.94, smoothstep(0.0, 0.5, v)) * mix(0.62, 1.0, vDepth));
  l += c * vec3(0.30, 0.19, 0.12) * pow(1.0 - max(dot(N, V), 0.0), 2.0);
  gl_FragColor = vec4(l, 1.0);
  #include <colorspace_fragment>
}`;

const LEAF_VERT = /* glsl */ `${COMMON}
attribute vec3 iPos;
attribute vec4 iQuat;
attribute vec2 iRnd;
attribute float iGrow;
varying vec2 vUv;
varying vec3 vN, vW;
varying float vSeed;
vec3 leaf(float u, float v){
  float w = 0.175 * pow(max(sin(3.1416 * pow(v, 0.82)), 0.0), 0.72);
  float droop = 0.55 * v + 0.35 * v * v;
  return vec3(u * w, v * cos(droop * 0.6), -v * sin(droop * 0.6) * 0.8 + abs(u) * w * 0.35);
}
void main(){
  vUv = position.xy; vSeed = iRnd.y;
  vec3 p = leaf(position.x, position.y);
  vec3 n = normalize(cross(leaf(position.x + 0.1, position.y) - p, leaf(position.x, position.y + 0.04) - p) + vec3(0.0, 0.0, 1e-5));
  p.z += sin(uTime * 1.1 + iRnd.y * 30.0) * 0.03 * position.y;
  vN = normalize(normalMatrix * turn(iQuat, n));
  vec4 w = modelMatrix * vec4(sway(iPos) + turn(iQuat, p * iRnd.x * iGrow), 1.0);
  vW = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
const LEAF_FRAG = /* glsl */ `${LIGHT}
varying vec2 vUv;
varying vec3 vN, vW;
varying float vSeed;
void main(){
  vec3 V = normalize(cameraPosition - vW);
  vec3 N = normalize(vN);
  bool back = dot(N, V) < 0.0;
  if (back) N = -N;
  float x = abs(vUv.x);
  vec3 c = mix(vec3(0.030, 0.062, 0.022), vec3(0.090, 0.128, 0.036), vSeed);
  float vein = smoothstep(0.90, 1.0, sin((vUv.y - x * 0.10) * 95.0)) * (1.0 - x);
  c = mix(c, vec3(0.24, 0.31, 0.10), max(vein * 0.35, smoothstep(0.09, 0.02, x) * 0.8));
  if (back) c = mix(c, vec3(0.17, 0.22, 0.10), 0.5);
  vec3 l = lit(N, c, 0.55 + 0.5 * vUv.y);
  l += vec3(0.95, 0.70, 0.48) * pow(max(dot(reflect(-KEY, N), V), 0.0), 18.0) * 0.16;
  gl_FragColor = vec4(l, 1.0);
  #include <colorspace_fragment>
}`;

/** Loose petals. Each carries where and when it was let go; the fall itself is worked out here. */
const FALL_LIFE = 7;
const FALL_VERT = /* glsl */ `${PETAL}
uniform float uTime;
attribute vec3 iPos, iVel;
attribute vec3 iBorn; /* time, size, seed */
varying vec2 vUv;
varying vec3 vN, vW;
varying float vSeed, vDepth;
vec3 spin(vec3 p, float a, float b){
  p.yz = mat2(cos(a), sin(a), -sin(a), cos(a)) * p.yz;
  p.xz = mat2(cos(b), sin(b), -sin(b), cos(b)) * p.xz;
  return p;
}
void main(){
  float age = uTime - iBorn.x;
  vUv = position.xy; vSeed = iBorn.z; vDepth = 0.8;
  if (age < 0.0 || age > ${FALL_LIFE.toFixed(1)}) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  float s = iBorn.z * 6.28;
  float a = age * (1.4 + iBorn.z) + s, b = age * 0.9 + s * 2.0;
  vec3 local = petal(position.x, position.y, 0.0, 0.9) - vec3(0.5, 0.1, 0.0);
  vec3 n = cross(local - (petal(position.x, position.y - 0.05, 0.0, 0.9) - vec3(0.5, 0.1, 0.0)), petal(position.x + 0.05, position.y, 0.0, 0.9) - vec3(0.5, 0.1, 0.0) - local);
  float size = iBorn.y * smoothstep(0.0, 0.25, age) * (1.0 - smoothstep(5.6, 7.0, age));
  vec3 w = iPos + iVel * (1.0 - exp(-age * 1.6)) / 1.6;
  w.y -= 58.0 * age + 6.0 * sin(age * 2.6 + s);
  w.x += sin(age * 1.35 + s) * 34.0 * smoothstep(0.0, 1.0, age) - 9.0 * age;
  w += spin(local * size, a, b);
  vN = normalize(spin(n, a, b) + vec3(0.0, 0.0, 1e-5));
  vW = w;
  gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
}`;

const DUST_VERT = /* glsl */ `
uniform float uTime, uScale;
attribute vec3 aVel;
attribute vec3 aBorn; /* time, size, seed. A negative time drifts for ever. */
varying float vA;
void main(){
  vec3 p = position;
  float ph = aBorn.z * 6.28;
  if (aBorn.x < 0.0) {
    float sp = 0.4 + aBorn.z;
    p += vec3(sin(uTime * 0.35 * sp + ph) * 38.0, sin(uTime * 0.27 * sp + ph * 2.0) * 46.0, 0.0);
    vA = 0.75 * smoothstep(-0.2, 1.0, sin(uTime * (0.6 + sp) + ph * 3.0));
  } else {
    float u = (uTime - aBorn.x) / 1.7;
    if (u < 0.0 || u > 1.0) { gl_PointSize = 0.0; gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
    p += aVel * u * 1.7 * (1.0 - 0.34 * u) + vec3(sin(ph + u * 4.0) * 16.0 * u, -26.0 * u * u, 0.0);
    vA = smoothstep(0.0, 0.09, u) * (1.0 - smoothstep(0.35, 1.0, u));
  }
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_PointSize = aBorn.y * uScale * (${DIST.toFixed(1)} / -mv.z);
  gl_Position = projectionMatrix * mv;
}`;
const DUST_FRAG = /* glsl */ `
varying float vA;
void main(){
  float d = length(gl_PointCoord - 0.5) * 2.0;
  float a = (exp(-d * d * 5.0) + 0.6 * smoothstep(0.3, 0.0, d)) * smoothstep(1.0, 0.7, d);
  gl_FragColor = vec4(1.0, 0.80, 0.46, a * vA);
}`;

/* ---------------------------------------------------------------- scene */

interface Flower {
  pos: THREE.Vector3;
  size: number;
  /** How open it sits when nobody is near, and how open it can get. */
  rest: number;
  most: number;
  open: number;
  grow: number;
  /** Seconds it stays open after someone was near. */
  hold: number;
  perch: boolean;
}

export type Araliya = ReturnType<typeof createAraliya>;

/** Builds the branch and returns what the page needs to drive it. Throws without WebGL. */
export function createAraliya(canvas: HTMLCanvasElement, { still, small }: { still: boolean; small: boolean }) {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, small ? 2 : 1.75));
  renderer.setClearColor(0x000000, 0);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(40, 1, 10, 4000);
  camera.position.z = DIST;
  const branch = new THREE.Group();
  scene.add(branch);
  const rand = seeded(0x3f9a1c7b);
  const between = (a: number, b: number) => a + (b - a) * rand();

  const uTime = { value: 0 };
  const uBend = { value: new THREE.Vector2() };
  const uFrom = { value: new THREE.Vector3() };
  const uGrown = { value: still ? 1e6 : 0 };
  const uThread = { value: 0 };
  const uHand = { value: new THREE.Vector3(999, 999, 0) };
  const uniforms = { uTime, uBend, uFrom, uGrown, uThread, uHand };

  const add = (parent: THREE.Object3D, object: THREE.Mesh | THREE.LineSegments | THREE.Points, order: number) => {
    object.frustumCulled = false;
    object.renderOrder = order;
    parent.add(object);
    return object;
  };
  const floats = (data: number[] | Float32Array, size: number) => new THREE.Float32BufferAttribute(data, size);
  const instanced = (data: number[] | Float32Array, size: number) => new THREE.InstancedBufferAttribute(new Float32Array(data), size);

  /* Wood, moss and the gold thread that draws them in. */
  const limbs = LIMBS.map((l, i) => makeLimb(l.points, l.from, l.to, i ? 40 : small ? 130 : 200, i ? 12 : 18));
  const shell = buildShell(limbs, small ? 20000 : 44000, rand);
  const wood = new THREE.BufferGeometry();
  wood.setAttribute('position', floats(shell.pos, 3));
  wood.setAttribute('normal', floats(shell.nor, 3));
  wood.setAttribute('aInfo', floats(shell.info, 3));
  wood.setIndex(shell.idx);
  add(branch, new THREE.Mesh(wood, new THREE.ShaderMaterial({ uniforms, vertexShader: BARK_VERT, fragmentShader: BARK_FRAG, side: THREE.DoubleSide })), 1);

  const blade = new THREE.InstancedBufferGeometry();
  blade.setAttribute('position', floats([-0.5, 0, 0, 0.5, 0, 0, -0.38, 0.5, 0, 0.38, 0.5, 0, 0, 1, 0], 3));
  blade.setAttribute('uv', floats([0, 0, 1, 0, 0, 0.5, 1, 0.5, 0.5, 1], 2));
  blade.setIndex([0, 1, 2, 1, 3, 2, 2, 3, 4]);
  blade.setAttribute('aOff', instanced(shell.moss.off, 3));
  blade.setAttribute('aNrm', instanced(shell.moss.nrm, 3));
  blade.setAttribute('aRnd', instanced(shell.moss.rnd, 4));
  blade.instanceCount = shell.moss.off.length / 3;
  add(branch, new THREE.Mesh(blade, new THREE.ShaderMaterial({ uniforms, vertexShader: MOSS_VERT, fragmentShader: MOSS_FRAG, side: THREE.DoubleSide })), 2);

  let thread: THREE.Object3D | null = null;
  if (!still) {
    const wire = new THREE.BufferGeometry();
    wire.setAttribute('position', floats(shell.thread, 3));
    thread = add(branch, new THREE.LineSegments(wire, new THREE.ShaderMaterial({ uniforms, vertexShader: THREAD_VERT, fragmentShader: THREAD_FRAG, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending })), 6);
  }

  /* A whorl of leaves and a head of flowers at the end of every limb. */
  const flowers: Flower[] = [];
  const leafAt: THREE.Vector3[] = [];
  const quats = { flower: [] as number[], leaf: [] as number[] };
  const rnds = { flower: [] as number[], leaf: [] as number[] };
  const depth: number[] = [];
  const basis = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const dir = new THREE.Vector3();
  limbs.forEach((limb, li) => {
    const tip = limb.curve.getPointAt(1);
    const along = limb.curve.getTangentAt(1);
    const side = new THREE.Vector3().crossVectors(along, UP).normalize();
    const over = new THREE.Vector3().crossVectors(side, along).normalize();
    const around = (angle: number, spread: number) =>
      dir.copy(along).multiplyScalar(Math.cos(spread)).addScaledVector(side, Math.cos(angle) * Math.sin(spread)).addScaledVector(over, Math.sin(angle) * Math.sin(spread)).normalize();

    const leaves = small ? 7 : 9;
    for (let i = 0; i < leaves; i++) {
      const d = around((i / leaves) * TAU + between(-0.25, 0.25), between(0.85, 1.45)).clone();
      // They stand behind the flowers.
      d.z = Math.min(d.z, -0.1);
      d.normalize();
      const x = new THREE.Vector3().crossVectors(d, new THREE.Vector3(0, 0.6, 0.8)).normalize();
      basis.makeBasis(x, d, new THREE.Vector3().crossVectors(x, d));
      q.setFromRotationMatrix(basis);
      const at = tip.clone().addScaledVector(along, -between(0, 0.22));
      at.z -= 0.3;
      leafAt.push(at);
      quats.leaf.push(q.x, q.y, q.z, q.w);
      rnds.leaf.push(between(1.0, 1.5), rand());
    }
    const count = (small ? 6 : 8) + (li % 2);
    for (let i = 0; i < count; i++) {
      const bud = i >= count - 2;
      const ring = i === 0 ? 0 : i < 6 ? 1 : 2;
      const d = around(i * 2.4 + li, ring === 0 ? 0.1 : ring === 1 ? between(0.55, 0.95) : between(1.0, 1.35)).clone();
      const pos = tip.clone().addScaledVector(d, bud ? 0.72 : ring === 0 ? 0.5 : between(0.48, 0.66));
      pos.z += 0.3;
      // They look out towards the visitor.
      const face = d.addScaledVector(new THREE.Vector3(0, 0.05, 1), bud ? 0.1 : 0.85).normalize();
      q.setFromUnitVectors(UP, face).multiply(new THREE.Quaternion().setFromAxisAngle(UP, rand() * TAU));
      const size = bud ? 0.26 : between(0.37, 0.47);
      const rest = bud ? 0.03 : between(0.38, 0.72);
      flowers.push({ pos, size, rest, most: bud ? 0.3 : between(0.93, 1), open: still ? (bud ? 0.05 : 0.88) : 0, grow: still ? 1 : 0, hold: 0, perch: !bud });
      quats.flower.push(q.x, q.y, q.z, q.w);
      rnds.flower.push(size, rand());
      // The ones underneath are in the shade of the others.
      depth.push(clamp01((pos.z - tip.z + 0.25) / 0.95));
    }
  });

  const petalGrid = (turns: number, nu: number, nv: number) => {
    const g = new THREE.InstancedBufferGeometry();
    const pos: number[] = [];
    const turnBy: number[] = [];
    const idx: number[] = [];
    for (let k = 0; k < turns; k++) {
      const base = pos.length / 3;
      for (let i = 0; i <= nv; i++) for (let j = 0; j <= nu; j++) pos.push((j / nu) * 2 - 1, i / nv, 0), turnBy.push((k / 5) * TAU);
      for (let i = 0; i < nv; i++) for (let j = 0; j < nu; j++) {
        const a = base + i * (nu + 1) + j;
        idx.push(a, a + 1, a + nu + 1, a + 1, a + nu + 2, a + nu + 1);
      }
    }
    g.setAttribute('position', floats(pos, 3));
    g.setAttribute('aTurn', floats(turnBy, 1));
    g.setIndex(idx);
    return g;
  };
  const heads = petalGrid(5, 4, 9);
  heads.setAttribute('iPos', instanced(flowers.flatMap((f) => f.pos.toArray()), 3));
  heads.setAttribute('iQuat', instanced(quats.flower, 4));
  heads.setAttribute('iRnd', instanced(rnds.flower, 2));
  heads.setAttribute('iDepth', instanced(depth, 1));
  const openAttr = instanced(new Float32Array(flowers.map((f) => f.open)), 1).setUsage(THREE.DynamicDrawUsage);
  const growAttr = instanced(new Float32Array(flowers.map((f) => f.grow)), 1).setUsage(THREE.DynamicDrawUsage);
  heads.setAttribute('iOpen', openAttr);
  heads.setAttribute('iGrow', growAttr);
  heads.instanceCount = flowers.length;
  add(branch, new THREE.Mesh(heads, new THREE.ShaderMaterial({ uniforms, vertexShader: FLOWER_VERT, fragmentShader: FLOWER_FRAG, side: THREE.DoubleSide })), 4);

  const foliage = petalGrid(1, 4, 10);
  const leafGrow = instanced(new Float32Array(leafAt.length).fill(still ? 1 : 0), 1).setUsage(THREE.DynamicDrawUsage);
  foliage.setAttribute('iPos', instanced(leafAt.flatMap((p) => p.toArray()), 3));
  foliage.setAttribute('iQuat', instanced(quats.leaf, 4));
  foliage.setAttribute('iRnd', instanced(rnds.leaf, 2));
  foliage.setAttribute('iGrow', leafGrow);
  foliage.instanceCount = leafAt.length;
  add(branch, new THREE.Mesh(foliage, new THREE.ShaderMaterial({ uniforms, vertexShader: LEAF_VERT, fragmentShader: LEAF_FRAG, side: THREE.DoubleSide })), 3);

  /* Falling petals, and gold dust: a few motes that always drift, the rest follows the pointer. */
  const FALLS = small ? 50 : 90;
  const falls = petalGrid(1, 3, 6);
  const fallPos = instanced(new Float32Array(FALLS * 3), 3);
  const fallVel = instanced(new Float32Array(FALLS * 3), 3);
  const fallBorn = instanced(new Float32Array(FALLS * 3).fill(-99), 3);
  falls.setAttribute('iPos', fallPos);
  falls.setAttribute('iVel', fallVel);
  falls.setAttribute('iBorn', fallBorn);
  falls.instanceCount = FALLS;
  const MOTES = small ? 24 : 54;
  const DUST = MOTES + 260;
  const dust = new THREE.BufferGeometry();
  const dustPos = floats(new Float32Array(DUST * 3), 3);
  const dustVel = floats(new Float32Array(DUST * 3), 3);
  const dustBorn = floats(new Float32Array(DUST * 3), 3);
  const uScale = { value: 1 };
  if (!still) {
    add(scene, new THREE.Mesh(falls, new THREE.ShaderMaterial({ uniforms, vertexShader: FALL_VERT, fragmentShader: FLOWER_FRAG, side: THREE.DoubleSide })), 5);
    dust.setAttribute('position', dustPos);
    dust.setAttribute('aVel', dustVel);
    dust.setAttribute('aBorn', dustBorn);
    for (let i = 0; i < DUST; i++) dustBorn.setXYZ(i, i < MOTES ? -1 : 1e9, between(5, 13), rand());
    add(scene, new THREE.Points(dust, new THREE.ShaderMaterial({ uniforms: { uTime, uScale }, vertexShader: DUST_VERT, fragmentShader: DUST_FRAG, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending })), 7);
  }

  let W = 1;
  let H = 1;
  let scale = 1;
  let progress = 0;
  let longest = 1;
  let growing = !still;
  let frame = 0;
  let last = 0;
  let nextFall = 0;
  let nextFlower = 0;
  let nextWake = 6;
  let nextDust = 0;
  const speed = new THREE.Vector2();
  const hand = { x: 0, y: 0, on: false, lastX: 0, lastY: 0, dx: 0, dy: 0 };
  const local = new THREE.Vector3();
  const spot = new THREE.Vector3();

  const swayed = (p: THREE.Vector3, out: THREE.Vector3) => {
    const w = Math.min(1.2, Math.max(0, -p.x / REACH)) ** 2;
    const t = uTime.value;
    return out.set(p.x + uBend.value.x * w * 0.35, p.y + (Math.sin(t * 0.72 + p.x * 0.32) * 0.045 + uBend.value.y) * w, p.z + (Math.sin(t * 0.51 + p.x * 0.4) * 0.05 + uBend.value.x * 0.5) * w);
  };
  const flowerWorld = (f: Flower) => branch.localToWorld(swayed(f.pos, spot));

  /** Scrolling on: the branch lifts past the visitor's shoulder. */
  const place = () => {
    const p = progress;
    branch.scale.setScalar(scale);
    branch.position.set(W / 2 + p * W * 0.16, H / 2 - DROP + p * H * 0.5, p * 380);
    branch.rotation.z = -p * 0.16;
    branch.updateMatrixWorld(true);
  };

  const letGo = (at: THREE.Vector3, vx: number, vy: number) => {
    const i = nextFall++ % FALLS;
    fallPos.setXYZ(i, at.x, at.y, at.z + 20);
    fallVel.setXYZ(i, vx, vy, (Math.random() - 0.5) * 60);
    fallBorn.setXYZ(i, uTime.value, scale * (0.34 + Math.random() * 0.14), Math.random());
    for (const a of [fallPos, fallVel, fallBorn]) a.needsUpdate = true;
  };
  const sprinkle = (x: number, y: number, push: number) => {
    const i = MOTES + (nextDust++ % (DUST - MOTES));
    const r = () => Math.random() - 0.5;
    dustPos.setXYZ(i, x + r() * 18, y + r() * 18, 60 + r() * 60);
    dustVel.setXYZ(i, r() * 70 * push, (r() + 0.25) * 70 * push, 0);
    dustBorn.setXYZ(i, uTime.value, 5 + Math.random() * 9, Math.random());
    for (const a of [dustPos, dustVel, dustBorn]) a.needsUpdate = true;
  };

  const tick = (dt: number) => {
    uTime.value += dt;
    const now = uTime.value;
    if (growing) {
      const t = Math.min(1, now / GROW);
      uGrown.value = (1 - (1 - t) ** 1.5) * (longest + 420);
      uThread.value = smooth(0, 0.08, t) * (1 - smooth(0.72, 1, t));
      leafAt.forEach((p, i) => leafGrow.setX(i, smooth(130, 420, uGrown.value - branch.localToWorld(local.copy(p)).distanceTo(uFrom.value))));
      leafGrow.needsUpdate = true;
      if (t >= 1) {
        growing = false;
        uGrown.value = 1e6;
        leafGrow.array.fill(1);
        if (thread instanceof THREE.LineSegments) {
          branch.remove(thread);
          thread.geometry.dispose();
          (thread.material as THREE.Material).dispose();
          thread = null;
        }
      }
    }

    // Brushing past pushes the branch, and it swings back.
    const hx = hand.x - W / 2;
    const hy = H / 2 - hand.y;
    const inScene = local.set(hx, hy, 0);
    branch.worldToLocal(inScene);
    uHand.value.set(hand.on ? inScene.x : 999, inScene.y, inScene.z);
    const reach = { x: inScene.x, y: inScene.y };
    let touching = false;

    if (nextWake < now) {
      // Left alone, one head after another opens by itself.
      nextWake = now + 3.5;
      const f = flowers[Math.floor(Math.random() * flowers.length)]!;
      for (const g of flowers) if (g.pos.distanceTo(f.pos) < 0.7) g.hold = 4;
    }
    flowers.forEach((f, i) => {
      if (f.grow < 1) {
        if (growing) f.grow = Math.max(f.grow, smooth(200, 480, uGrown.value - flowerWorld(f).distanceTo(uFrom.value)));
        else f.grow = Math.min(1, f.grow + dt * 1.5);
        growAttr.setX(i, f.grow);
        growAttr.needsUpdate = true;
      }
      const d = hand.on ? Math.hypot(f.pos.x - reach.x, f.pos.y - reach.y) : 99;
      if (d < 0.9) touching = true;
      if (d < 1.9) f.hold = Math.max(f.hold, 5 * (1 - d / 3));
      f.hold = Math.max(0, f.hold - dt);
      const want = f.grow < 0.6 ? 0 : f.hold > 0 ? f.most : f.rest;
      f.open += (want - f.open) * (1 - Math.exp(-dt * (want > f.open ? 3.4 : 0.7)));
      openAttr.setX(i, f.open);
    });
    openAttr.needsUpdate = true;

    if (touching) {
      speed.x += Math.max(-60, Math.min(60, hand.dx)) * 0.02;
      speed.y -= Math.max(-60, Math.min(60, hand.dy)) * 0.026;
      if (Math.hypot(hand.dx, hand.dy) > 26 && Math.random() < 0.3) letGo(spot.set(hx, hy, 30), hand.dx * 2, -hand.dy);
    }
    const bend = uBend.value;
    speed.addScaledVector(bend, -26 * dt).multiplyScalar(Math.exp(-2.6 * dt));
    bend.addScaledVector(speed, dt);
    bend.clampLength(0, 0.75);

    if (hand.on) {
      const far = Math.hypot(hx - hand.lastX, hy - hand.lastY);
      for (let k = 1, n = Math.min(8, Math.floor(far / 11)); k <= n; k++) sprinkle(hand.lastX + ((hx - hand.lastX) * k) / n, hand.lastY + ((hy - hand.lastY) * k) / n, 1);
      if (far > 11) [hand.lastX, hand.lastY] = [hx, hy];
    }
    hand.dx = hand.dy = 0;

    if (!growing && now > nextFlower) {
      nextFlower = now + 1.3 + Math.random() * 1.8;
      const f = flowers[Math.floor(Math.random() * flowers.length)]!;
      if (f.perch) letGo(flowerWorld(f), (Math.random() - 0.5) * 40, 0);
    }
    place();
    renderer.render(scene, camera);
  };

  const step = (now: number) => {
    tick(Math.min((now - last) / 1000, 1 / 20));
    last = now;
    frame = requestAnimationFrame(step);
  };
  const draw = () => {
    place();
    renderer.render(scene, camera);
  };

  return {
    /** Settles when the shaders are ready, so that the first frame does not hold up the page. */
    ready: renderer.compileAsync(scene, camera),
    /** `room` is how far down the branch may hang before it meets the headline. */
    resize(width: number, height: number, room: number) {
      W = Math.max(1, width);
      H = Math.max(1, height);
      renderer.setSize(W, H, false);
      camera.fov = (2 * Math.atan(H / 2 / DIST) * 180) / Math.PI;
      camera.aspect = W / H;
      camera.updateProjectionMatrix();
      scale = W < 768 ? Math.min(W * 0.112, Math.max(26, (room - DROP) / 4)) : Math.min(W * 0.054, H * 0.098);
      uScale.value = renderer.getPixelRatio() * (W < 768 ? 0.8 : 1);
      uFrom.value.set(W / 2 + scale * 1.6, H / 2 - DROP + scale * 0.3, 0);
      longest = scale * (REACH + 2);
      for (let i = 0; i < MOTES; i++) dustPos.setXYZ(i, (hash2(i, 1) - 0.42) * W, (hash2(i, 2) - 0.5) * H, hash2(i, 3) * 160 - 60);
      dustPos.needsUpdate = true;
      draw();
    },
    run(on: boolean) {
      if (still || on === frame > 0) return;
      cancelAnimationFrame(frame);
      frame = 0;
      if (!on) return;
      last = performance.now();
      frame = requestAnimationFrame(step);
    },
    /** 0 with the headline, 1 with the calendar. */
    setProgress(p: number) {
      // Moving on shakes a few petals loose.
      if (!still && p > progress + 0.012 && p < 0.9 && Math.random() < 0.55) {
        const f = flowers[Math.floor(Math.random() * flowers.length)]!;
        letGo(flowerWorld(f), -40 - Math.random() * 120, 30);
      }
      progress = p;
      if (still) draw();
    },
    pointerAt(x: number, y: number) {
      if (!hand.on) [hand.lastX, hand.lastY] = [x - W / 2, H / 2 - y];
      else {
        hand.dx += x - hand.x;
        hand.dy += y - hand.y;
      }
      Object.assign(hand, { x, y, on: true });
    },
    pointerGone() {
      hand.on = false;
    },
    /** A tap opens the flowers around it and lets a handful of petals go. */
    tap(x: number, y: number) {
      if (still) return;
      const at = new THREE.Vector3(x - W / 2, H / 2 - y, 40);
      for (let i = 0; i < 12; i++) letGo(at, (Math.random() - 0.5) * 320, 60 + Math.random() * 240);
      for (let i = 0; i < 26; i++) sprinkle(at.x, at.y, 3);
      branch.worldToLocal(at);
      for (const f of flowers) if (Math.hypot(f.pos.x - at.x, f.pos.y - at.y) < 2.6) f.hold = 6;
      speed.y -= 0.9 * Math.exp(-Math.abs(at.y + 2) / 3);
    },
    /** Where a butterfly can sit, in pixels of the canvas. Null while that flower is not there. */
    perches: flowers.flatMap((f, i) =>
      f.perch
        ? [
            {
              id: `araliya-${i}`,
              at: () => {
                if (f.grow < 0.95) return null;
                const p = flowerWorld(f).project(camera);
                const x = ((p.x + 1) / 2) * W;
                const y = ((1 - p.y) / 2) * H;
                return x > 16 && x < W - 16 && y > 84 && y < H - 16 ? { x, y } : null;
              },
            },
          ]
        : [],
    ),
    dispose() {
      cancelAnimationFrame(frame);
      scene.traverse((o) => {
        if (o instanceof THREE.Mesh || o instanceof THREE.LineSegments || o instanceof THREE.Points) {
          o.geometry.dispose();
          (o.material as THREE.Material).dispose();
        }
      });
      renderer.dispose();
    },
  };
}
