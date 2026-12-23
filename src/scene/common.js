import * as THREE from 'three';

/* ---------- deterministic randomness: the forest is the same on every visit ---------- */
export function rng(seed) {
  let s = seed >>> 0;
  const f = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  f.range = (a, b) => a + (b - a) * f();
  return f;
}

/* ---------- world layout, in metres. The camera stands at x=0, z=0 looking down -z ---------- */
export const EYE = 1.5;
export const SLIT = { x: 0.35, z: -19.5, y0: 2.0, y1: 7.0 };
export const FIGURE = { x: -0.42, z: -14.4 };
export const MOON = new THREE.Vector3(0.7, 0.6, -0.34).normalize();

export const pathX = (z) => 0.55 * Math.sin(z * 0.24 + 1.1) - 0.1;

const hash2 = (x, y) => {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
};
const vnoise = (x, y) => {
  const xi = Math.floor(x), yi = Math.floor(y);
  let fx = x - xi, fy = y - yi;
  fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
  const a = hash2(xi, yi), b = hash2(xi + 1, yi), c = hash2(xi, yi + 1), d = hash2(xi + 1, yi + 1);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
};
export function groundY(x, z) {
  const d = Math.abs(x - pathX(z));
  const bank = Math.min(1, Math.max(0, (d - 1.05) / 2.6));
  const lift = bank * bank * (3 - 2 * bank);
  const n = vnoise(x * 0.6, z * 0.6) * 0.7 + vnoise(x * 1.9 + 7, z * 1.9) * 0.3;
  return lift * (0.28 + n * 0.75) + (n - 0.5) * 0.05 * (1 - lift);
}

/* ---------- one tileable RGBA noise texture, computed on load. No image files ----------
   R soft fbm   G dry-brush fibres (stretched along v)   B speckle cells   A fine grain */
export function makeNoise(size = 256) {
  const r = rng(77);
  const lattice = (n, m) => {
    const g = new Float32Array(n * m);
    for (let i = 0; i < g.length; i++) g[i] = r();
    return (u, v) => {
      const x = u * n, y = v * m;
      const xi = Math.floor(x), yi = Math.floor(y);
      let fx = x - xi, fy = y - yi;
      fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
      const x0 = xi % n, x1 = (xi + 1) % n, y0 = (yi % m) * n, y1 = ((yi + 1) % m) * n;
      const a = g[x0 + y0], b = g[x1 + y0], c = g[x0 + y1], d = g[x1 + y1];
      return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
    };
  };
  const soft = [lattice(5, 5), lattice(11, 11), lattice(23, 23), lattice(47, 47), lattice(97, 97)];
  const fibre = [lattice(37, 3), lattice(83, 5), lattice(171, 9), lattice(256, 21)];
  const cellsN = 14, cells = [];
  for (let i = 0; i < cellsN * cellsN; i++) cells.push([r(), r(), r()]);
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size, v = y / size, i = (y * size + x) * 4;
      let s = 0, a = 0.5, sum = 0;
      for (const f of soft) { s += f(u, v) * a; sum += a; a *= 0.55; }
      s = Math.min(1, Math.max(0, (s / sum - 0.5) * 1.9 + 0.5));
      const fb = fibre[0](u, v) * 0.3 + fibre[1](u, v) * 0.3 + fibre[2](u, v) * 0.25 + fibre[3](u, v) * 0.15;
      const cx = u * cellsN, cy = v * cellsN, ix = Math.floor(cx), iy = Math.floor(cy);
      let best = 9;
      for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
        const c = cells[((ix + ox + cellsN) % cellsN) + ((iy + oy + cellsN) % cellsN) * cellsN];
        const dx = ix + ox + c[0] - cx, dy = iy + oy + c[1] - cy;
        best = Math.min(best, Math.sqrt(dx * dx + dy * dy) / (0.12 + c[2] * c[2] * 0.75));
      }
      data[i] = s * 255;
      data[i + 1] = Math.min(255, Math.max(0, ((fb - 0.5) * 2.1 + 0.5) * 255));
      data[i + 2] = Math.min(1, best) * 255;
      data[i + 3] = r() * 255;
    }
  }
  const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}

/* ---------- lighting shared by every surface and by the fog ---------- */
export const LIGHT_GLSL = /* glsl */ `
uniform vec3 uMoon;
uniform float uTime;
uniform float uGlow;
uniform sampler2D uNoise;
const vec3 MOON_COL = vec3(0.52, 0.78, 0.80);
const vec3 SLIT_COL = vec3(1.0, 0.66, 0.33);
const vec2 SLIT_XZ = vec2(${SLIT.x.toFixed(3)}, ${SLIT.z.toFixed(3)});
const vec2 SLIT_Y = vec2(${SLIT.y0.toFixed(3)}, ${SLIT.y1.toFixed(3)});
const vec3 FIG = vec3(${FIGURE.x.toFixed(3)}, 0.0, ${FIGURE.z.toFixed(3)});

// How much moonlight gets through the canopy above p. Following the light
// direction up to one plane is what turns fog into shafts.
float canopy(vec3 p) {
  vec2 q = p.xz - uMoon.xz / uMoon.y * p.y;
  vec2 drift = vec2(uTime * 0.0011, uTime * 0.0006);
  float a = textureLod(uNoise, q * 0.021 + drift + vec2(0.13, 0.41), 0.0).r;
  float b = textureLod(uNoise, q * 0.083 - drift * 1.7, 0.0).r;
  float open = smoothstep(0.55, 0.85, a * 0.62 + b * 0.42);
  // long gaps between the crowns, aligned with the line of sight so that each
  // one is seen edge-on and reads as a shaft
  float s = dot(q - vec2(-8.0, -12.3), vec2(0.90, -0.43)) + (b - 0.5) * 0.9;
  float along = dot(q, vec2(0.43, 0.90));
  vec4 g = (vec4(s) - vec4(0.0, 3.1, -2.7, 5.6)) / vec4(1.05, 0.42, 0.50, 0.75);
  vec4 shafts = exp(-g * g) * vec4(1.0, 0.62, 0.50, 0.70);
  float broken = 0.45 + 0.75 * smoothstep(0.25, 0.70, textureLod(uNoise, vec2(along * 0.045 + uTime * 0.0021, s * 0.05), 0.0).r);
  return open * 0.16 + dot(shafts, vec4(1.0)) * broken * 1.5;
}

vec3 slitPoint(vec3 p) { return vec3(SLIT_XZ.x, clamp(p.y, SLIT_Y.x, SLIT_Y.y), SLIT_XZ.y); }

// soft shadow the person throws towards the camera
float figureShadow(vec3 p) {
  vec2 d = SLIT_XZ - p.xz;
  float t = clamp(dot(FIG.xz - p.xz, d) / dot(d, d), 0.0, 1.0);
  float gap = length(p.xz + d * t - FIG.xz);
  float len = length(FIG.xz - p.xz);
  float s = smoothstep(0.16, 0.42 + len * 0.10, gap);
  return mix(1.0, s, step(0.001, t) * 0.8 * exp(-len * 0.16));
}

vec3 surface(vec3 P, vec3 N, vec3 V, vec3 albedo, float gloss, float thin) {
  // moon, coming from behind: rims and lit-through leaves
  float m = canopy(P);
  float nl = dot(N, uMoon);
  float lit = max(nl, 0.0) + thin * max(-nl, 0.0) * 0.9;
  vec3 H = normalize(uMoon + V);
  float pw = mix(12.0, 190.0, gloss);
  float spec = pow(max(dot(N, H), 0.0), pw) * (pw + 6.0) * 0.022 * gloss;
  vec3 c = MOON_COL * m * (albedo * lit * 2.1 + spec * 1.6);

  // the slit, a vertical line of light
  vec3 L = slitPoint(P) - P;
  float d2 = dot(L, L);
  L *= inversesqrt(d2);
  float sh = figureShadow(P);
  float fall = 15.0 * uGlow / (1.2 + d2 * 0.62) * sh;
  float sl = dot(N, L);
  float slit = max(sl, 0.0) + thin * max(-sl, 0.0) * 0.8;
  vec3 H2 = normalize(L + V);
  float spec2 = pow(max(dot(N, H2), 0.0), pw) * (pw + 6.0) * 0.022 * gloss;
  c += SLIT_COL * fall * (albedo * slit * 1.5 + spec2 * 1.4);

  // wet night air: cool from above, a little more from the clearing side
  float up = N.y * 0.5 + 0.5;
  float side = max(dot(N, normalize(vec3(0.86, 0.16, 0.34))), 0.0);
  float rim = pow(1.0 - max(dot(N, V), 0.0), 3.0);
  c += albedo * (mix(vec3(0.006, 0.010, 0.010), vec3(0.060, 0.105, 0.098), up) + vec3(0.16, 0.25, 0.235) * side * side);
  c += vec3(0.16, 0.25, 0.245) * rim * (0.10 + side) * (0.10 + gloss * 0.32);
  return c;
}
`;

export const WIND_GLSL = /* glsl */ `
vec3 gust(vec3 p, float t) {
  float a = sin(p.x * 0.31 + t * 0.55) + sin(p.z * 0.23 - t * 0.41 + p.x * 0.11);
  float b = sin(p.x * 0.9 + p.z * 0.7 + t * 1.30);
  return vec3(a * 0.55 + b * 0.22, 0.0, a * 0.25 - b * 0.18);
}
`;
