import * as THREE from 'three';
import { rng } from './kit.js';

/* Watercolour over ink, computed from geometry.
   1  each jittered sample draws surfaces (pigment, normal, id, depth) and traces their contours
   2  samples average into clean line work and flat washes
   3  one pass lets the paint behave like paint: it drifts off the line, pools at its edge,
      settles into the grain of the paper and runs back on itself
   After that the picture is finished; showing it costs almost nothing. */

export function makeNoise(size = 256) {
  const r = rng(77);
  const lattice = (n) => { const g = new Float32Array(n * n).map(() => r()); return (u, v) => { const x = u * n, y = v * n, xi = Math.floor(x), yi = Math.floor(y); let a = x - xi, b = y - yi; a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b); const i = xi % n, j = (xi + 1) % n, k = (yi % n) * n, l = ((yi + 1) % n) * n; return (g[i + k] * (1 - a) + g[j + k] * a) * (1 - b) + (g[i + l] * (1 - a) + g[j + l] * a) * b; }; };
  const A = [4, 9, 19, 41].map(lattice), B = [6, 13, 29, 61].map(lattice), C = [43, 89, 128].map(lattice);
  const sum = (L, u, v, k) => { let s = 0, w = 0, a = 1; for (const f of L) { s += f(u, v) * a; w += a; a *= k; } return s / w; };
  const n8 = 9, cells = Array.from({ length: n8 * n8 }, () => [r(), r(), r()]);
  const d = new Uint8Array(size * size * 4), c8 = (v) => Math.max(0, Math.min(255, v * 255));
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = x / size, v = y / size, i = (y * size + x) * 4; let best = 9; const cx = u * n8, cy = v * n8, ix = Math.floor(cx), iy = Math.floor(cy);
    for (let oy = -1; oy < 2; oy++) for (let ox = -1; ox < 2; ox++) { const c = cells[((ix + ox + n8) % n8) + ((iy + oy + n8) % n8) * n8]; best = Math.min(best, Math.hypot(ix + ox + c[0] - cx, iy + oy + c[1] - cy) / (0.05 + c[2] ** 5 * 0.8)); }
    d[i] = c8((sum(A, u, v, 0.55) - 0.5) * 1.9 + 0.5); d[i + 1] = c8((sum(B, u, v, 0.6) - 0.5) * 1.9 + 0.5);
    d[i + 2] = c8((sum(C, u, v, 0.8) - 0.5) * 1.5 + 0.5); d[i + 3] = c8(best * 0.5);
  }
  const t = new THREE.DataTexture(d, size, size); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}

const SURFACE_V = /* glsl */ `
in vec3 pig; in vec4 info; in vec3 loc; in vec3 ln;
uniform mat4 uSun;
out vec3 vP, vN, vPig, vL, vLN; out vec4 vSun; flat out vec4 vInfo;
void main() {
  vP = (modelMatrix * vec4(position, 1.0)).xyz; vN = mat3(modelMatrix) * normal; vPig = pig; vInfo = info; vL = loc; vLN = ln;
  vSun = uSun * vec4(vP, 1.0);
  gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0);
}`;
const SURFACE_F = /* glsl */ `
precision highp float;
in vec3 vP, vN, vPig, vL, vLN; in vec4 vSun; flat in vec4 vInfo;
layout(location = 0) out vec4 oPaint; layout(location = 1) out vec4 oForm;
uniform vec3 uLight, uAir; uniform float uHaze, uFar, uGlowY; uniform vec4 uCore;
uniform sampler2D tSun, uNoise;
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
// irregular plating: cut a cell in two, again and again, until it is small enough
vec4 plating(vec2 q, float s, float px, float seed) {
  s *= 2.3; // the coarse cell is cut unevenly, so no grid shows
  q += s * vec2(0.37, 0.61) * (1.0 + seed); q.y += s * 0.5 * hash(vec2(floor(q.x / s), seed)); 
  vec2 c = floor(q / s), f = fract(q / s), lo = vec2(0.0), hi = vec2(1.0);
  float h = hash(c + seed * 97.0);
  for (int i = 0; i < 5; i++) {
    vec2 z = (hi - lo) * s;
    if (min(z.x, z.y) < px * 9.0 || (i > 0 && h < 0.30)) break;
    float cut = 0.28 + 0.44 * hash(vec2(h * 57.0, float(i) + seed));
    if (z.x * (0.75 + 0.5 * h) > z.y) { float m = mix(lo.x, hi.x, cut); if (f.x < m) { hi.x = m; h = fract(h * 7.13 + 0.17); } else { lo.x = m; h = fract(h * 5.77 + 0.61); } }
    else { float m = mix(lo.y, hi.y, cut); if (f.y < m) { hi.y = m; h = fract(h * 6.31 + 0.29); } else { lo.y = m; h = fract(h * 4.87 + 0.83); } }
  }
  vec2 u = (f - lo) / (hi - lo), e = min(f - lo, hi - f) * s;
  float id = h * 0.35;
  vec2 z = (hi - lo) * s;
  if (h > 0.84 && min(z.x, z.y) > px * 14.0) { // louvres
    float k = floor(z.y / max(px * 5.0, s * 0.024)); id += (abs(u.x - 0.5) < 0.36 && abs(u.y - 0.5) < 0.36) ? 0.12 + 0.2 * step(0.5, fract(u.y * k)) : 0.0;
  } else if (h > 0.56 && min(z.x, z.y) > px * 12.0) { // fasteners in the corners
    float b = max(px * 1.6, s * 0.005); id += length(e - vec2(b * 3.2)) < b ? 0.3 : 0.0;
  } else if (h > 0.46 && min(z.x, z.y) > px * 22.0) { // inset hatch
    id += min(e.x, e.y) > min(z.x, z.y) * 0.16 ? 0.17 : 0.0;
  }
  return vec4(id, h, u);
}
float sunlit(vec3 n) {
  vec3 s = vSun.xyz / vSun.w * 0.5 + 0.5;
  if (any(lessThan(s, vec3(0.0))) || any(greaterThan(s, vec3(1.0)))) return 1.0;
  return step(s.z - 0.0016 - 0.003 * (1.0 - max(dot(n, uLight), 0.0)), texture(tSun, s.xy).r);
}
void main() {
  vec3 N = normalize(vN), V = normalize(cameraPosition - vP); if (dot(N, V) < 0.0) N = -N;
  float dist = -(viewMatrix * vec4(vP, 1.0)).z, id = vInfo.x, p = vInfo.y;
  vec3 a = abs(vLN), pigm = vPig; float tone = 0.0;
  vec2 q = a.x > a.y && a.x > a.z ? vL.zy : a.y > a.z ? vL.xz : vL.xy;
  float px = max(length(dFdx(q)), length(dFdy(q)));
  if (p > 0.0) {
    vec4 w = plating(q + id * 13.0, p, px, id); id += w.x;
    tone = (w.y - 0.5) * 0.16;
    if (w.y > 0.955) pigm = mix(pigm, vec3(0.30, 1.30, 1.9), 0.75);            // odd replacement panels
    else if (w.y > 0.90) pigm += vec3(0.55, 0.42, 0.34);
  } else if (p < 0.0 && a.y < 0.5) {                                              // façades
    vec2 s = vec2(-p, -p * 1.25), c = floor(q / s), f = fract(q / s); float h = hash(c + id * 51.0), band = hash(vec2(floor(c.x / 5.0), id * 9.0));
    if (px < s.x * 0.34) { float win = step(0.18, f.x) * step(f.x, 0.84) * step(0.24, f.y) * step(f.y, 0.80) * step(0.22, h) * step(0.25, band); id += win * 0.25; tone += win * (h > 0.90 ? -0.5 : 0.30 + 0.35 * h); if (win > 0.5 && h > 0.93) pigm = vec3(0.02, 0.45, 1.3); }
    else tone += 0.12 * band;
    id += 0.1 * step(0.5, band);
  }
  // three tones, like a plan of washes: paper, first wash, second wash
  float nl = dot(N, uLight), sun = nl > 0.04 ? sunlit(N) : 0.0;
  float lit = sun * smoothstep(0.04, 0.10, nl), half_ = lit * (1.0 - smoothstep(0.42, 0.50, nl));
  float sky = N.y * 0.5 + 0.5, under = 1.0 - smoothstep(0.16, 0.30, sky);
  float shade = 1.0 - lit;
  vec3 cool = vec3(1.55, 0.98, 0.52), warmth = vec3(0.30, 0.62, 0.90);
  vec3 sh = mix(cool, warmth * 1.1 + 0.25, 0.30 * smoothstep(0.35, 0.0, sky));
  vec3 D = pigm * (0.42 + 0.30 * half_ + 0.55 * shade + tone) + sh * (0.10 * half_ + 0.60 * shade + 0.55 * under * shade + max(tone, 0.0) * 0.8);
  // the open core lights whatever faces it
  vec3 C = uCore.xyz - vP; float cd = length(C); float glow = uCore.w * max(dot(N, C / cd), 0.0) / (1.0 + cd * cd * 0.42) * (0.4 + shade);
  D = max(D * (1.0 - min(glow * 1.6, 0.72)) + vec3(-0.02, 0.26, 0.86) * min(glow * 1.5, 0.75), 0.0);
  float air = 1.0 - exp(-max(dist - 24.0, 0.0) / uHaze);
  D = mix(D, uAir * (0.65 + 0.35 * shade), air);
  D *= 1.0 - vInfo.z * 0.96;
  oPaint = vec4(D, vInfo.z);
  vec3 nv = mat3(viewMatrix) * N;
  oForm = vec4(nv.xy, fract(id), min(dist / uFar, 1.0));
}`;

const QUAD = 'out vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const HEAD = 'precision highp float; in vec2 vUv;\n';

const GATHER = HEAD + /* glsl */ `
layout(location = 0) out vec4 oPaint; layout(location = 1) out vec4 oLine;
uniform sampler2D tPaint, tForm, tPrevPaint, tPrevLine, uNoise; uniform vec2 uRes; uniform float uBlend, uUnit, uFar, uHaze;
void main() {
  // the hand is steady, not perfect
  vec2 sq = vUv * vec2(uRes.x / uRes.y, 1.0), hand = (texture(uNoise, sq * 0.9).rg - 0.5) * 2.2 * uUnit + (texture(uNoise, sq * 4.1).gr - 0.5) * 0.9 * uUnit;
  vec2 uv = vUv + hand / uRes, o = 0.62 * uUnit / uRes;
  vec4 c = texture(tForm, uv), l = texture(tForm, uv - vec2(o.x, 0.0)), r = texture(tForm, uv + vec2(o.x, 0.0)), u = texture(tForm, uv + vec2(0.0, o.y)), d = texture(tForm, uv - vec2(0.0, o.y));
  float z = max(c.w, 1e-4), rim = max(abs(l.w + r.w - 2.0 * c.w), abs(u.w + d.w - 2.0 * c.w)) / z;
  float outline = smoothstep(0.012, 0.045, rim);
  float crease = smoothstep(0.22, 0.55, length(l.xy - r.xy) + length(u.xy - d.xy));
  float seam = smoothstep(0.004, 0.012, abs(l.z - r.z) + abs(u.z - d.z));
  float dist = c.w * uFar, near = exp(-max(dist - 24.0, 0.0) / (uHaze * 0.75));
  float tiny = 1.0 - smoothstep(30.0, 150.0, dist) * 0.55;
  vec4 line = vec4(max(outline, crease * 0.72) * near, seam * near * tiny, c.w, step(c.w, 0.999));
  vec4 paint = texture(tPaint, uv);
  oPaint = mix(texture(tPrevPaint, vUv), paint, uBlend); oLine = mix(texture(tPrevLine, vUv), line, uBlend);
}`;

/* Compose: sky, reserve of white paper, and the behaviour of water */
const WASH = HEAD + /* glsl */ `
out vec4 o;
uniform sampler2D tPaint, tLine, uNoise; uniform vec2 uRes; uniform vec3 uBack; uniform float uUnit, uPortrait, uVignette;
vec4 N(vec2 p) { return texture(uNoise, p); }
float reserve(vec2 uv, vec2 sq) { // 1 painted, 0 bare paper
  float n = (N(sq * 0.55 + 0.2).r - 0.5) * 0.30 + (N(sq * 1.9).g - 0.5) * 0.10;
  if (uVignette > 0.5) { vec2 c = (uv - 0.5) * 2.0, e = min(uv, 1.0 - uv); return smoothstep(0.012, 0.055, min(e.x, e.y) + n * 0.12) * (1.0 - smoothstep(0.86, 0.92, length(c * vec2(0.86, 0.92)) + n * 0.9)); }
  float side = uPortrait > 0.5 ? smoothstep(0.468, 0.435, uv.y + n * 0.16) * smoothstep(0.075, 0.105, uv.y - n * 0.05) : smoothstep(0.545, 0.585, uv.x + n * 0.42 - (uv.y - 0.45) * 0.10);
  return side * smoothstep(0.004, 0.030, uv.y + n * 0.05) * smoothstep(1.0, 0.975, uv.y - n * 0.10) * smoothstep(1.0, 0.985, uv.x - n * 0.08);
}
vec4 at(vec2 uv) {
  vec4 p = texture(tPaint, uv); float solid = texture(tLine, uv).w;
  vec2 sq = uv * vec2(uRes.x / uRes.y, 1.0);
  vec3 sky = vec3(0.0);
  if (uVignette < 0.5) { // wet-in-wet sky: cerulean above, warm smog near the roofs
    float c = N(sq * 0.33 + 0.55).r * 0.7 + N(sq * 0.85).g * 0.3;
    sky = vec3(0.95, 0.40, 0.17) * smoothstep(0.30, 1.05, uv.y + (c - 0.5) * 0.9) * 0.85 + vec3(0.05, 0.30, 0.46) * smoothstep(0.75, 0.25, uv.y) * 0.42;
    sky *= 0.45 + 0.75 * smoothstep(0.34, 0.62, c);
  }
  else sky = uBack * 2.2 * (0.35 + 1.5 * smoothstep(0.35, 0.65, N(sq * 0.6 + 0.3).r));
  p.rgb = mix(sky, p.rgb, solid);
  return p;
}
void main() {
  vec2 sq = vUv * vec2(uRes.x / uRes.y, 1.0), px = uUnit / uRes;
  vec4 a = N(sq * 0.8 + 0.37), b = N(sq * 2.6 + 0.11), g = N(sq * 5.3);
  vec2 drift = (vec2(a.r, a.g) - 0.5) * 9.0 * px + (vec2(b.r, b.g) - 0.5) * 5.0 * px; // paint never quite meets the line
  vec2 uv = vUv + drift;
  float m = reserve(uv, uv * vec2(uRes.x / uRes.y, 1.0));
  vec4 here = at(uv); vec3 soft = vec3(0.0); float ms = 0.0;
  for (int i = 0; i < 12; i++) { float t = float(i) * 2.399; vec2 q = uv + vec2(cos(t), sin(t)) * px * (2.0 + 6.5 * sqrt(float(i) / 12.0)); vec4 s = at(q); soft += s.rgb; ms += reserve(q, q * vec2(uRes.x / uRes.y, 1.0)); }
  soft /= 12.0; ms /= 12.0;
  vec3 D = mix(here.rgb, soft, 0.22);
  D += max(here.rgb - soft, 0.0) * 0.85 - max(soft - here.rgb, 0.0) * 0.22;           // pigment pools inside its own edge
  float pool = a.r * 0.6 + b.g * 0.4;
  D *= 0.56 + 0.92 * smoothstep(0.18, 0.86, pool);                                  // unequal loading of the brush
  float run = abs(N(sq * 0.47 + 0.7).r - 0.52), back = smoothstep(0.018, 0.0, run) * smoothstep(0.35, 0.6, a.g); // back-runs
  D += D * back * 0.42;
  D *= 1.0 + (g.b - 0.5) * 0.62 + (N(sq * 1.7).b - 0.5) * 0.20;                       // granulation
  float rim = smoothstep(0.0, 0.5, m) * (1.0 - ms);                                 // tide mark where the painting stops
  D = D * m + (D * 0.9 + vec3(0.10, 0.07, 0.04) * (1.0 - uVignette)) * rim * m * 1.1;
  // spatter around the edge of the wash
  float drop = 1.0 - smoothstep(0.30, 0.36, N(sq * 0.92 + 0.13).a), zone = smoothstep(0.0, 0.25, reserve(vUv + vec2(0.075, 0.0), sq)) * (1.0 - m) * (1.0 - uVignette);
  D += vec3(0.50, 0.30, 0.20) * drop * zone * 0.8 * (0.6 + g.b);
  o = vec4(D, here.a);
}`;

/* What is shown each frame: paper, pigment, ink, then steam and light over them */
const SHOW = HEAD + /* glsl */ `
out vec4 o;
uniform sampler2D tWash, tLine, uNoise; uniform vec2 uRes, uTilt, uFocus; uniform float uUnit, uTime, uReveal, uPortrait, uVignette, uLive, uClear, uSoak;
vec4 N(vec2 p) { return texture(uNoise, p); }
void main() {
  float asp = uRes.x / uRes.y; vec2 uv = vUv, sq = uv * vec2(asp, 1.0);
  float dep = texture(tLine, uv).z;
  uv += uTilt * (1.0 / (1.0 + dep * 26.0) - 0.42);                                   // the sheet has depth when you move
  vec4 w = texture(tWash, uv), k = texture(tLine, uv);
  float paperN = N(sq * 5.3).b, tooth = N(sq * 11.0 + 0.3).b;
  vec3 paper = vec3(0.905, 0.896, 0.862) * (1.0 + (paperN - 0.5) * 0.040 + (tooth - 0.5) * 0.030);

  if (uClear > 0.5) paper = vec3(1.0);
  float n = N(sq * 0.62 + 0.4).r;
  float order = length((uv - uFocus) * vec2(asp, 1.0)) * 0.55 + n * 0.55;
  float drawn = smoothstep(0.0, 0.10, uReveal * 2.5 - uv.y * 0.35 - n * 0.55 - abs(uv.x - uFocus.x) * 0.4);
  float soaked = smoothstep(0.0, 0.16, (min(uReveal, uSoak) - 0.30) * 2.5 - order), front = soaked * (1.0 - soaked) * 4.0;

  vec3 D = w.rgb * soaked * (1.0 + front * 0.5);
  if (uLive > 0.5) { // steam rising through the dock lifts the pigment
    float s = N(vec2(sq.x * 0.55 + uTime * 0.006, sq.y * 0.40 - uTime * 0.020)).r * 0.6 + N(vec2(sq.x * 1.2 - uTime * 0.011, sq.y * 0.9 - uTime * 0.034)).g * 0.4;
    D *= 1.0 - 0.50 * smoothstep(0.52, 0.80, s) * smoothstep(0.62, 0.02, uv.y);
  }
  float breath = 1.0 + uLive * (0.10 * sin(uTime * 1.1) + 0.05 * sin(uTime * 2.7));
  vec2 f = (uv - uFocus) * vec2(asp, 1.0);
  float halo = exp(-pow(length(f * vec2(1.0, 0.40)) * mix(11.0, 19.0, uPortrait), 1.2)) * breath * soaked * (1.0 - uVignette);
  D = D * (1.0 - halo * 0.55) + vec3(0.0, 0.10, 0.40) * halo;
  vec3 c = paper * exp(-D);

  // ink: firm outlines, hair-thin plating, drier where the paper stands proud
  float reach = 1.0;
  if (uVignette < 0.5) reach = uPortrait > 0.5 ? smoothstep(0.478, 0.445, uv.y + (n - 0.5) * 0.03) * smoothstep(0.070, 0.11, uv.y) : mix(0.0, 1.0, smoothstep(0.40, 0.64, uv.x + (n - 0.5) * 0.10));
  else reach = smoothstep(0.0, 0.085, min(min(uv.x, 1.0 - uv.x), min(uv.y, 1.0 - uv.y)) + (n - 0.5) * 0.07);
  float dry = 0.78 + 0.34 * smoothstep(0.30, 0.62, paperN);
  float line = min(1.0, k.x * 0.94 + k.y * 0.44) * dry * drawn * reach * (1.0 - halo * 0.6);
  c = mix(c, vec3(0.020, 0.030, 0.048), line * 0.90);
  float core = smoothstep(0.35, 0.9, w.a) * soaked;
  c = mix(c, vec3(1.0, 0.93, 0.72) * (0.96 + 0.06 * breath), core * 0.92);
  float alpha = uClear > 1.5 ? max(smoothstep(0.010, 0.030, k.z), smoothstep(0.2, 0.7, k.x)) : 1.0; // cut out, for the courier
  o = vec4(pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.2)) * alpha, alpha);
}`;

export class Painter {
  constructor(renderer) {
    this.r = renderer; this.noise = makeNoise();
    this.sun = new THREE.WebGLRenderTarget(2048, 2048); this.sun.depthTexture = new THREE.DepthTexture(2048, 2048, THREE.UnsignedIntType);
    this.flat = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide });
    const u = this.u = { uNoise: { value: this.noise }, uRes: { value: new THREE.Vector2() }, uUnit: { value: 1 }, uFar: { value: 320 }, uHaze: { value: 62 }, uPortrait: { value: 0 }, uVignette: { value: 0 } };
    this.surface = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: SURFACE_V, fragmentShader: SURFACE_F, side: THREE.DoubleSide, uniforms: { ...u, uSun: { value: new THREE.Matrix4() }, tSun: { value: this.sun.depthTexture }, uLight: { value: new THREE.Vector3() }, uAir: { value: new THREE.Vector3(0.42, 0.24, 0.17) }, uCore: { value: new THREE.Vector4() }, uGlowY: { value: 0 } } });
    const mk = (f, x) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: QUAD, fragmentShader: f, depthTest: false, depthWrite: false, uniforms: { ...u, ...x } });
    const t = () => ({ value: null });
    this.gather = mk(GATHER, { tPaint: t(), tForm: t(), tPrevPaint: t(), tPrevLine: t(), uBlend: { value: 1 } });
    this.wash = mk(WASH, { tPaint: t(), tLine: t(), uBack: { value: new THREE.Vector3() } });
    this.show = mk(SHOW, { tWash: t(), tLine: t(), uTilt: { value: new THREE.Vector2() }, uFocus: { value: new THREE.Vector2(0.75, 0.6) }, uTime: { value: 0 }, uReveal: { value: 0 }, uLive: { value: 1 }, uClear: { value: 0 }, uSoak: { value: 9 } });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    this.quad = new THREE.Mesh(g, this.show); this.quad.frustumCulled = false; this.stage = new THREE.Scene(); this.stage.add(this.quad); this.eye = new THREE.Camera();
    this.scene = new THREE.Scene(); this.n = 0; this.goal = 0;
  }
  pass(m, target) { this.quad.material = m; this.r.setRenderTarget(target); this.r.render(this.stage, this.eye); }

  /* subject: { geometry, camera, light:[x,y,z], reach, centre:[x,y,z], core:[x,y,z,strength], vignette } */
  begin(subject, w, h, samples) {
    this.free();
    const float = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
    this.w = w; this.h = h; this.goal = samples; this.n = 0; this.camera = subject.camera;
    this.form = new THREE.WebGLRenderTarget(w, h, { ...float, count: 2, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    this.sum = [0, 1].map(() => new THREE.WebGLRenderTarget(w, h, { ...float, count: 2, depthBuffer: false }));
    this.done = new THREE.WebGLRenderTarget(w, h, { ...float, depthBuffer: false });
    this.u.uRes.value.set(w, h); this.u.uUnit.value = Math.max(subject.vignette ? h / 620 : Math.min(h / 900, w / 700), 0.62);
    this.u.uPortrait.value = w / h < 0.85 ? 1 : 0; this.u.uVignette.value = subject.vignette ? 1 : 0;
    this.scene.clear(); this.mesh = new THREE.Mesh(subject.geometry, this.surface); this.mesh.frustumCulled = false; this.scene.add(this.mesh);
    const L = new THREE.Vector3(...subject.light).normalize(), c = new THREE.Vector3(...subject.centre), R = subject.reach;
    const s = new THREE.OrthographicCamera(-R, R, R, -R, 0.1, R * 4); s.position.copy(c).addScaledVector(L, R * 2); s.lookAt(c); s.updateMatrixWorld();
    this.surface.uniforms.uSun.value.multiplyMatrices(s.projectionMatrix, s.matrixWorldInverse); this.surface.uniforms.uLight.value.copy(L);
    this.wash.uniforms.uBack.value.set(...(subject.back ?? [0, 0, 0]));
    this.surface.uniforms.uCore.value.set(...(subject.core ?? [0, 0, 0, 0]));
    this.scene.overrideMaterial = this.flat; this.r.setRenderTarget(this.sun); this.r.setClearColor(0, 0); this.r.render(this.scene, s); this.scene.overrideMaterial = null;
  }
  step() {
    if (this.n >= this.goal) return true;
    const { camera: cam, w, h, n } = this, e = cam.projectionMatrix.elements, i = cam.isOrthographicCamera ? 12 : 8, x = e[i], y = e[i + 1];
    e[i] += (((n + 1) * 0.7548777) % 1 - 0.5) * 2 / w; e[i + 1] += (((n + 1) * 0.5698403) % 1 - 0.5) * 2 / h;
    this.r.setRenderTarget(this.form); this.r.setClearColor(0, 0); this.r.render(this.scene, cam); e[i] = x; e[i + 1] = y;
    const g = this.gather.uniforms, [a, b] = this.sum;
    g.tPaint.value = this.form.textures[0]; g.tForm.value = this.form.textures[1]; g.tPrevPaint.value = a.textures[0]; g.tPrevLine.value = a.textures[1]; g.uBlend.value = 1 / (n + 1);
    this.pass(this.gather, b); this.sum.reverse(); this.n++;
    if (this.n === this.goal) this.finish();
    return this.n >= this.goal;
  }
  finish() {
    const s = this.sum[0]; this.wash.uniforms.tPaint.value = s.textures[0]; this.wash.uniforms.tLine.value = s.textures[1];
    this.pass(this.wash, this.done); this.form.dispose(); this.form = null; this.sum[1].dispose(); this.sum.length = 1;
    this.show.uniforms.tWash.value = this.done.texture; this.show.uniforms.tLine.value = s.textures[1];
  }
  present(target = null) { this.pass(this.show, target); }
  free() { this.form?.dispose(); this.sum?.forEach((t) => t.dispose()); this.done?.dispose(); this.form = this.sum = this.done = null; }
}
