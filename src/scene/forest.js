import * as THREE from 'three';
import { rng, groundY, pathX, SLIT, LIGHT_GLSL, WIND_GLSL } from './common.js';

const inst = (arr, n) => new THREE.InstancedBufferAttribute(new Float32Array(arr), n);

function shader(uniforms, vertexShader, fragmentShader, extra = {}) {
  return new THREE.ShaderMaterial({
    uniforms,
    vertexShader,
    fragmentShader: LIGHT_GLSL + fragmentShader,
    ...extra,
  });
}

function mesh(geo, mat) {
  const m = new THREE.Mesh(geo, mat);
  m.frustumCulled = false;
  m.matrixAutoUpdate = false;
  return m;
}

/* ================================ culms ================================ */

// Unit culm: y counts internodes, x/z lie on the unit circle, `ring` swells at each node.
function culmGeometry(nodes, radial) {
  const pos = [], nor = [], ring = [], idx = [];
  const rows = [[0.0, 1.0, 0], [0.018, 1.13, 0.75], [0.05, 1.0, -0.35], [0.09, 0.955, 0], [0.5, 0.95, 0], [0.93, 0.975, 0.1], [0.975, 1.07, 0.5], [0.99, 0.97, -0.4]];
  let count = 0;
  for (let n = 0; n < nodes; n++) for (const [y, r, s] of rows) {
    for (let k = 0; k <= radial; k++) {
      const a = (k / radial) * Math.PI * 2;
      pos.push(Math.cos(a), n + y, Math.sin(a));
      nor.push(Math.cos(a), -s * (y < 0.03 ? 1 : 1), Math.sin(a));
      ring.push(r);
    }
    count++;
  }
  const w = radial + 1;
  for (let r = 0; r < count - 1; r++) for (let k = 0; k < radial; k++) {
    const a = r * w + k, b = a + w;
    idx.push(a, b, a + 1, b, b + 1, a + 1);
  }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('ring', new THREE.Float32BufferAttribute(ring, 1));
  g.setIndex(idx);
  return g;
}

const culmVert = (nodes) => /* glsl */ `
attribute float ring;
attribute vec4 aBase;   // x y z radius
attribute vec4 aShape;  // internode length, lean x, lean z, seed
uniform float uTime;
varying vec3 vP; varying vec3 vN; varying vec3 vCulm;
${WIND_GLSL}
void main() {
  float h = position.y * aShape.x;
  float k = position.y / ${nodes.toFixed(1)};
  float r = aBase.w * ring * mix(1.0, 0.42, k * k);
  vec3 sway = gust(aBase.xyz, uTime) * 0.10;
  vec3 p = vec3(position.x * r, h, position.z * r);
  float s = h * h * 0.012;
  p.xz += (aShape.yz + sway.xz) * s + aShape.yz * h * 0.055;
  p += aBase.xyz;
  vP = p;
  vN = normalize(normal);
  vCulm = vec3(atan(position.z, position.x), position.y, aShape.w);
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;

const culmFrag = /* glsl */ `
varying vec3 vP; varying vec3 vN; varying vec3 vCulm;
void main() {
  vec3 N = normalize(vN);
  vec3 V = normalize(cameraPosition - vP);
  float f = fract(vCulm.y);
  float seed = vCulm.z;
  float node = floor(vCulm.y) + seed * 61.0;
  vec4 fib = texture2D(uNoise, vec2(vCulm.x * 0.48 + seed * 7.0, vCulm.y * 0.21 + seed * 3.0));
  vec4 blot = texture2D(uNoise, vec2(vCulm.x * 0.159 + seed, vP.y * 0.33 + seed * 5.0));
  vec3 a = mix(vec3(0.030, 0.050, 0.038), vec3(0.066, 0.080, 0.048), seed * seed);
  a *= 0.62 + 0.55 * fib.g;
  a = mix(a, vec3(0.022, 0.030, 0.024), smoothstep(0.55, 0.85, blot.r) * 0.75);
  float bloom = smoothstep(0.30, 0.0, f) * smoothstep(0.0, 0.03, f) + smoothstep(0.90, 0.97, f) * 0.6;
  a = mix(a, vec3(0.20, 0.24, 0.215), bloom * 0.30 * (0.5 + fib.r));
  float scar = smoothstep(0.022, 0.0, abs(f - 0.99)) + smoothstep(0.02, 0.0, f);
  a *= 1.0 - 0.8 * min(scar, 1.0);

  // rain running down: long wet tracks with a few beads, only resolved up close
  float dist = length(cameraPosition - vP);
  float near = 1.0 - smoothstep(5.0, 13.0, dist);
  float track = smoothstep(0.50, 0.72, texture2D(uNoise, vec2(vCulm.x * 0.95 + node * 0.37, vP.y * 0.11 + uTime * 0.004)).g);
  float bead = 1.0 - smoothstep(0.12, 0.42, texture2D(uNoise, vec2(vCulm.x * 0.8 + seed, vP.y * 1.15 + node)).b);
  float gloss = clamp(0.42 + 0.38 * track + 0.5 * bead * near, 0.0, 1.0);
  N = normalize(N + near * vec3(fib.g - 0.5, (bead * 0.7), fib.r - 0.5) * 0.26);
  vec3 c = surface(vP, N, V, a, gloss, 0.0);
  c += vec3(0.30, 0.42, 0.41) * bead * near * 0.10 * max(N.x, 0.0);
  // the clearing throws a long wet highlight down the right-hand side of each culm
  vec3 Hs = normalize(normalize(vec3(0.93, 0.10, -0.12)) + V);
  float streak = pow(max(dot(normalize(vec3(N.x, N.y * 0.4, N.z)), Hs), 0.0), 110.0);
  c += vec3(0.30, 0.44, 0.42) * streak * (0.14 + 0.62 * track) * (0.45 + 0.55 * smoothstep(0.35, 0.62, blot.r)) * near;
  c += a * vec3(0.13, 0.19, 0.18) * near * smoothstep(-0.4, 1.0, N.x);
  gl_FragColor = vec4(c, 1.0);
}`;

/* ================================ leaves ================================ */

// Blade along +x with a folded midrib. rows=5 is the full blade, rows=3 the light one.
function leafGeometry(rows) {
  const width = rows > 3 ? [0.18, 0.86, 1.0, 0.62, 0] : [0.25, 1.0, 0];
  const at = rows > 3 ? [0, 0.16, 0.40, 0.74, 1] : [0, 0.34, 1];
  const pos = [], idx = [];
  at.forEach((u, i) => { pos.push(u, -width[i], 0, u, 0, 1, u, width[i], 0); });
  for (let i = 0; i < rows - 1; i++) {
    const a = i * 3, b = a + 3;
    idx.push(a, b, a + 1, b, b + 1, a + 1, a + 1, b + 1, a + 2, b + 1, b + 2, a + 2);
  }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  return g;
}

const leafVert = /* glsl */ `
attribute vec4 aAt;    // xyz seed
attribute vec4 aDir;   // direction, length
attribute vec4 aFace;  // normal, width
uniform float uTime;
varying vec3 vP; varying vec3 vN; varying vec3 vLeaf;
${WIND_GLSL}
void main() {
  float u = position.x;
  float seed = aAt.w;
  vec3 D = aDir.xyz, F = aFace.xyz;
  vec3 S = normalize(cross(D, F));
  float len = aDir.w;
  float flutter = sin(uTime * (1.5 + seed * 1.6) + seed * 40.0 + aAt.x * 1.3);
  vec3 g = gust(aAt.xyz, uTime);
  float droop = (0.26 + seed * 0.34 + flutter * 0.05) * u * u;
  vec3 p = D * u + S * position.y * aFace.w + F * position.z * aFace.w * 0.22;
  p.y -= droop;
  p += (g * 0.055 + S * flutter * 0.035) * u;
  p *= len;
  p += aAt.xyz + g * 0.012 * max(aAt.y, 0.0);
  vec3 T = normalize(D - vec3(0.0, 2.0 * droop / max(u, 0.05), 0.0));
  vN = normalize(cross(S, T) + S * position.y * -0.35);
  if (dot(vN, F) < 0.0) vN = -vN;
  vP = p;
  vLeaf = vec3(u, position.y, seed);
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;

const leafFrag = /* glsl */ `
varying vec3 vP; varying vec3 vN; varying vec3 vLeaf;
void main() {
  vec3 V = normalize(cameraPosition - vP);
  vec3 N = normalize(vN);
  if (dot(N, V) < 0.0) N = -N;
  float seed = vLeaf.z;
  float dist = length(cameraPosition - vP);
  float near = 1.0 - smoothstep(3.0, 9.0, dist);
  vec3 a = mix(vec3(0.052, 0.115, 0.052), vec3(0.135, 0.170, 0.070), seed * seed);
  a = mix(a, vec3(0.19, 0.14, 0.06), step(0.955, seed) * 0.8);
  float rib = exp(-abs(vLeaf.y) * 13.0);
  float veins = texture2D(uNoise, vec2(vLeaf.y * 0.55 + seed * 9.0, vLeaf.x * 0.4)).g;
  a *= 0.72 + 0.5 * veins * near + 0.25 * rib;
  float bead = 1.0 - smoothstep(0.10, 0.40, texture2D(uNoise, vec2(vLeaf.y * 0.13 + seed * 5.0, vLeaf.x * 0.62 + seed)).b);
  bead *= near;
  N = normalize(N + vec3(veins - 0.5, bead * 0.8, 0.0) * 0.3 * near);
  vec3 c = surface(vP, N, V, a, 0.34 + bead * 0.6, 0.75);
  c += vec3(0.34, 0.45, 0.43) * bead * 0.16;
  gl_FragColor = vec4(c, 1.0);
}`;

/* ================================ twigs ================================ */

function twigGeometry() {
  const g = new THREE.InstancedBufferGeometry();
  const pos = [], idx = [];
  for (const y of [0, 1]) for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI * 2;
    pos.push(Math.cos(a), y, Math.sin(a));
  }
  for (let k = 0; k < 3; k++) { const n = (k + 1) % 3; idx.push(k, k + 3, n, n, k + 3, n + 3); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  return g;
}
const twigVert = /* glsl */ `
attribute vec4 aFrom; attribute vec4 aTo;
uniform float uTime;
varying vec3 vP; varying vec3 vN;
${WIND_GLSL}
void main() {
  vec3 axis = normalize(aTo.xyz - aFrom.xyz + vec3(0.0001));
  vec3 s = normalize(cross(axis, vec3(0.31, 0.2, 0.93)));
  vec3 t = cross(axis, s);
  vec3 c = mix(aFrom.xyz, aTo.xyz, position.y);
  vN = s * position.x + t * position.z;
  vP = c + vN * mix(aFrom.w, aTo.w, position.y) + gust(aFrom.xyz, uTime) * 0.012 * max(c.y, 0.0);
  gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0);
}`;
const twigFrag = /* glsl */ `
varying vec3 vP; varying vec3 vN;
void main() {
  gl_FragColor = vec4(surface(vP, normalize(vN), normalize(cameraPosition - vP), vec3(0.055, 0.065, 0.040), 0.35, 0.0), 1.0);
}`;

/* ================================ ground ================================ */

function groundGeometry(detail) {
  const nx = Math.round(70 * detail), nz = Math.round(110 * detail);
  const pos = [], idx = [];
  for (let j = 0; j <= nz; j++) {
    const v = j / nz, z = 1.5 - 52 * Math.pow(v, 1.7);
    for (let i = 0; i <= nx; i++) {
      const u = (i / nx) * 2 - 1;
      const x = pathX(z) + Math.sign(u) * Math.pow(Math.abs(u), 1.7) * 26;
      pos.push(x, groundY(x, z), z);
    }
  }
  const w = nx + 1;
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const a = j * w + i, b = a + w;
    idx.push(a, a + 1, b, b, a + 1, b + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
const groundVert = /* glsl */ `
varying vec3 vP; varying vec3 vN;
void main() { vP = position; vN = normal; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`;

const groundFrag = /* glsl */ `
varying vec3 vP; varying vec3 vN;
vec2 h2(vec2 p) { p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3))); return fract(sin(p) * 43758.5453); }

// slabs: nearest and second-nearest centre, plus the offset to the nearest one
vec4 slabs(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  float a = 9.0, b = 9.0; vec2 to = vec2(0.0);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 g = vec2(float(x), float(y));
    vec2 r = g + 0.5 + (h2(i + g) - 0.5) * 0.82 - f;
    float d = dot(r, r);
    if (d < a) { b = a; a = d; to = r; } else if (d < b) b = d;
  }
  return vec4(sqrt(a), sqrt(b), to);
}

// mirror image of the slit: how close the reflected ray passes to a vertical line
vec3 mirror(vec3 P, vec3 R, float rough) {
  vec2 d = SLIT_XZ - P.xz;
  float rr = max(dot(R.xz, R.xz), 1e-4);
  float t = dot(d, R.xz) / rr;
  if (t <= 0.0) return vec3(0.0);
  float miss = length(d - R.xz * t);
  float y = P.y + R.y * t;
  float w = 0.05 + rough * t;
  float hit = exp(-miss * miss / (w * w)) * min(1.0, 0.16 / w) * 2.4;
  hit *= smoothstep(SLIT_Y.x - 1.6 - w, SLIT_Y.x + 0.3, y) * (1.0 - smoothstep(SLIT_Y.y, SLIT_Y.y + 2.5 + w, y));
  vec2 fd = FIG.xz - P.xz;
  float ft = dot(fd, R.xz) / rr;
  float block = (ft > 0.0 && ft < t) ? smoothstep(0.12, 0.42, length(fd - R.xz * ft)) : 1.0;
  float glow = 0.10 / (0.35 + miss * miss * 0.35);
  return SLIT_COL * uGlow * (hit * 7.5 * mix(1.0, block, step(P.y + R.y * ft, 1.75)) + glow);
}

void main() {
  vec3 V = cameraPosition - vP;
  float dist = length(V); V /= dist;
  float px = 0.55 * sin(vP.z * 0.24 + 1.1) - 0.1;
  float off = abs(vP.x - px);
  vec4 n1 = texture2D(uNoise, vP.xz * 0.13);
  vec4 n2 = texture2D(uNoise, vP.xz * 0.71);
  float path = 1.0 - smoothstep(0.95, 1.65, off + (n1.r - 0.5) * 1.1);

  vec4 s = slabs(vec2(vP.x * 1.45, vP.z * 1.02) + (n1.rg - 0.5) * 0.7);
  float gap = s.y - s.x;
  float stone = smoothstep(0.03, 0.20, gap);
  float detail = 1.0 - smoothstep(7.0, 24.0, dist);

  vec3 moss = mix(vec3(0.016, 0.030, 0.016), vec3(0.062, 0.088, 0.030), n2.r * n1.r * 1.6);
  vec3 rock = mix(vec3(0.030, 0.036, 0.035), vec3(0.075, 0.080, 0.074), n2.r) * (0.7 + 0.6 * n2.g);
  vec3 a = mix(moss, mix(vec3(0.004, 0.006, 0.006), rock, stone), path);

  vec3 N = normalize(vN);
  vec2 dome = -s.zw * vec2(1.25, 1.02) * 0.62 * stone * smoothstep(0.12, 0.62, s.x);
  vec2 grit = (vec2(n2.r, n1.r) - 0.5) * 0.30 + (vec2(texture2D(uNoise, vP.xz * 2.3).r, texture2D(uNoise, vP.zx * 2.1 + 0.4).r) - 0.5) * 0.28 * detail;
  // rain rings on standing water
  float water = path * (1.0 - stone) + path * smoothstep(0.47, 0.33, n1.r) * 0.7;
  water = clamp(water, 0.0, 1.0);
  vec2 rip = vec2(sin(vP.x * 21.0 + uTime * 2.1 + n2.r * 9.0), sin(vP.z * 17.0 - uTime * 1.7 + n2.g * 9.0)) * 0.020;
  vec2 tilt = mix((dome + grit) * mix(1.6, 0.85, path), rip + grit * 0.10, water);
  N = normalize(N + vec3(tilt.x, 0.0, tilt.y));

  float gloss = mix(0.10, mix(0.62, 0.95, water), path);
  vec3 c = surface(vP, N, V, a, gloss, 0.0);

  vec3 R = reflect(-V, N);
  R.y = abs(R.y);
  float fres = 0.035 + 0.965 * pow(1.0 - max(dot(N, V), 0.0), 5.0);
  float wet = mix(0.10, mix(0.30, 1.0, smoothstep(0.0, 0.32, gap) * 0.75 + water * 0.25), path);
  vec3 sky = mix(vec3(0.023, 0.038, 0.037), vec3(0.005, 0.010, 0.010), smoothstep(0.0, 0.7, R.y));
  sky += MOON_COL * 0.16 * pow(max(dot(R, uMoon), 0.0), 5.0);
  c += (sky + mirror(vP, R, mix(0.050, 0.014, water))) * fres * wet * mix(0.8, 1.2, water);
  gl_FragColor = vec4(c, 1.0);
}`;

/* ================================ rocks ================================ */

function rockGeometry(detail, seed) {
  const g = new THREE.IcosahedronGeometry(1, detail);
  const p = g.attributes.position, r = rng(seed);
  const planes = Array.from({ length: 9 }, () => {
    const v = new THREE.Vector3(r() * 2 - 1, r() * 1.4 - 0.3, r() * 2 - 1).normalize();
    return [v, 0.62 + r() * 0.26];
  });
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize();
    let m = 1;
    for (const [n, d] of planes) { const k = v.dot(n); if (k > d) m = Math.min(m, 0.25 + 0.75 * d / k); }
    v.multiplyScalar(m * (1 + 0.05 * Math.sin(v.x * 9 + seed) * Math.sin(v.y * 8) * Math.sin(v.z * 10)));
    p.setXYZ(i, v.x, v.y, v.z);
  }
  // smooth normals on non-indexed geometry: the displaced direction is close enough, faceting is added in the shader
  const n = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).normalize(); n.set([v.x, v.y, v.z], i * 3); }
  g.computeVertexNormals();
  const flat = g.attributes.normal;
  for (let i = 0; i < p.count; i++) {
    v.set(n[i * 3] * 0.6 + flat.getX(i) * 0.4, n[i * 3 + 1] * 0.6 + flat.getY(i) * 0.4, n[i * 3 + 2] * 0.6 + flat.getZ(i) * 0.4).normalize();
    flat.setXYZ(i, v.x, v.y, v.z);
  }
  return g;
}
const rockVert = /* glsl */ `
varying vec3 vP; varying vec3 vN;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vP = w.xyz; vN = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
const rockFrag = /* glsl */ `
varying vec3 vP; varying vec3 vN;
void main() {
  vec3 N = normalize(vN);
  vec3 V = normalize(cameraPosition - vP);
  vec4 n = texture2D(uNoise, vP.xz * 0.55 + vP.y * 0.21);
  vec4 f = texture2D(uNoise, vP.zy * 1.7 + vP.x * 0.6);
  float moss = smoothstep(0.30, 0.75, N.y + (n.r - 0.5) * 0.9);
  vec3 a = mix(vec3(0.034, 0.040, 0.038) * (0.6 + f.r), mix(vec3(0.028, 0.045, 0.018), vec3(0.085, 0.110, 0.036), f.r), moss);
  N = normalize(N + (vec3(f.r, n.r, f.g) - 0.5) * mix(0.35, 0.8, moss));
  gl_FragColor = vec4(surface(vP, N, V, a, mix(0.66, 0.10, moss), 0.0), 1.0);
}`;

/* ================================ rain ================================ */

const rainVert = /* glsl */ `
attribute vec4 aDrop;
uniform float uTime;
varying float vA; varying vec3 vP;
void main() {
  float fall = fract(aDrop.y - uTime * (0.85 + aDrop.w * 0.35));
  vec3 p = vec3(aDrop.x, fall * 9.0 - 0.3, aDrop.z);
  p += vec3(-0.035, 1.0, 0.0) * position.y * (0.16 + aDrop.w * 0.16);
  float d = max(-p.z, 0.5);
  p.x += position.x * 0.0011 * d;
  vP = p; vA = 1.0 - abs(position.y * 2.0 - 1.0);
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;
const rainFrag = /* glsl */ `
varying float vA; varying vec3 vP;
void main() {
  vec3 L = slitPoint(vP) - vP;
  vec3 c = MOON_COL * canopy(vP) * 0.20 + SLIT_COL * uGlow * 1.7 / (1.0 + dot(L, L)) + 0.012;
  gl_FragColor = vec4(c * vA * 0.55, 1.0);
}`;

/* ================================ planting ================================ */

export function buildForest(uniforms, q) {
  const group = new THREE.Group();
  const r = rng(20261222);
  const NODES = 26;

  const culms = { near: [[], []], far: [[], []] };
  const leaves = { near: [], far: [] };   // [x y z seed dx dy dz len nx ny nz w]
  const twigs = [];
  const tops = [];

  const addCulm = (x, z, rad, inter, lx, lz, near) => {
    const seed = r();
    const set = near ? culms.near : culms.far;
    set[0].push(x, groundY(x, z) - 0.25, z, rad);
    set[1].push(inter, lx, lz, seed);
    return { x, z, rad, inter, lx, lz };
  };
  const along = (c, h) => {
    const s = h * h * 0.012;
    return [c.x + c.lx * s + c.lx * h * 0.055, h + groundY(c.x, c.z) - 0.25, c.z + c.lz * s + c.lz * h * 0.055];
  };

  const D = new THREE.Vector3(), F = new THREE.Vector3(), T = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), Q = new THREE.Quaternion();
  const leaf = (list, x, y, z, dir, len, w) => {
    F.copy(up).addScaledVector(dir, -dir.y);
    F.x += r.range(-0.55, 0.55); F.z += r.range(-0.55, 0.55);
    F.addScaledVector(dir, -F.dot(dir)).normalize();
    list.push([x, y, z, r(), dir.x, dir.y, dir.z, len, F.x, F.y, F.z, w]);
  };
  // a twig with alternating leaves and a terminal fan, weighed down by water
  const spray = (list, x, y, z, yaw, pitch, length, size, n, sag = 0.5) => {
    const px = [x, y, z];
    D.set(Math.cos(yaw) * Math.cos(pitch), Math.sin(pitch), Math.sin(yaw) * Math.cos(pitch));
    const steps = Math.max(2, Math.ceil(n / 3));
    for (let i = 0; i < steps; i++) {
      const nx = [px[0] + D.x * length / steps, px[1] + D.y * length / steps, px[2] + D.z * length / steps];
      const rr = 0.0045 * (size / 0.25);
      twigs.push([...px, rr * (1 - i / steps * 0.6), ...nx, rr * (1 - (i + 1) / steps * 0.6)]);
      const last = i === steps - 1;
      const here = last ? Math.max(3, Math.ceil(n / steps)) : Math.floor(n / steps);
      for (let k = 0; k < here; k++) {
        const side = last ? (k / Math.max(1, here - 1) - 0.5) * 1.7 : (k % 2 ? 1 : -1) * r.range(0.5, 0.95);
        T.copy(D).applyQuaternion(Q.setFromAxisAngle(up, side));
        T.y -= r.range(0.05, 0.5); T.normalize();
        const t = last ? 1 : r();
        leaf(list, px[0] + (nx[0] - px[0]) * t, px[1] + (nx[1] - px[1]) * t, px[2] + (nx[2] - px[2]) * t,
          T, size * r.range(0.7, 1.25), r.range(0.062, 0.092));
      }
      px.splice(0, 3, ...nx);
      D.y -= sag / steps; D.normalize();
    }
  };

  /* foreground culms, placed by hand behind the title */
  const hero = [
    // x      z     radius inter  leanx leanz
    [-2.62, -3.1, 0.100, 0.62, 0.32, 0.0],
    [-3.05, -4.3, 0.105, 0.70, 0.75, -0.2],
    [-4.55, -4.9, 0.115, 0.72, 0.25, 0.1],
    [-2.72, -5.4, 0.062, 0.60, 0.80, 0.0],
    [-3.30, -6.6, 0.070, 0.66, 0.62, 0.1],
    [-5.75, -6.2, 0.105, 0.74, 0.42, 0.0],
    [-4.70, -7.9, 0.080, 0.70, 0.40, 0.2],
    [-2.95, -8.8, 0.058, 0.62, 0.55, 0.0],
    [-7.60, -7.4, 0.110, 0.76, 0.30, 0.0],
    [2.75, -7.2, 0.070, 0.66, -0.10, 0.0],
    [3.55, -9.6, 0.082, 0.70, 0.18, 0.0],
    [2.95, -12.6, 0.060, 0.64, 0.10, 0.0],
  ].map(([x, z, a, b, c, d]) => addCulm(x, z, a, b, c, d, true));
  tops.push(...hero.map((c) => [c, true]));

  /* the rest of the grove: jittered rows, thinning around the path and the slit */
  const step = 1.42 / Math.sqrt(q.density);
  for (let z = -8.5; z > -46; z -= step * (1 + -z * 0.012)) {
    const half = 7 + -z * 0.95;
    for (let x = -half * 1.5; x < half; x += step * (1 + -z * 0.018)) {
      const X = x + r.range(-0.6, 0.6) * step, Z = z + r.range(-0.6, 0.6) * step;
      const keep = r();
      const clear = Math.abs(X - pathX(Z));
      if (clear < 2.0 + r() * 0.9) continue;
      if (Z < SLIT.z + 5 && Math.abs(X - SLIT.x) < 2.3) continue;
      if (keep > 0.80) continue;
      const near = Z > -15;
      const c = addCulm(X, Z, r.range(0.036, 0.078), r.range(0.5, 0.76), r.range(-0.25, 0.6), r.range(-0.2, 0.2), near);
      tops.push([c, near]);
    }
  }

  /* foliage carried by the culms */
  const scale = q.leaves;
  for (const [c, near] of tops) {
    const d = -c.z;
    const n = Math.round((near ? 11 : d < 30 ? 8 : 5) * scale);
    const minH = d < 9 ? 3.1 : 2.6;
    const maxH = 3.4 + d * 0.62;
    for (let i = 0; i < n; i++) {
      const h = r.range(minH, Math.min(maxH, c.inter * NODES * 0.95));
      const [x, y, z] = along(c, h);
      const yaw = r() * Math.PI * 2;
      const big = d > 24 ? 1.75 : d > 14 ? 1.3 : 1;
      spray(near ? leaves.near : leaves.far, x, y, z, yaw, r.range(-0.1, 0.55), r.range(0.6, 1.4) * big, r.range(0.22, 0.34) * big, near ? 11 : 8, 0.7);
    }
  }

  /* sprays that catch the light around the slit */
  for (const [x, y, z, yaw] of [[-1.5, 6.6, -18.6, 0.3], [-1.9, 5.2, -18.2, 0.2], [-2.0, 3.4, -18.0, 0.1], [1.9, 6.9, -18.9, 2.8], [2.1, 5.6, -18.3, 3.0], [2.4, 4.0, -18.0, 3.2], [-1.2, 7.4, -19.0, 0.6], [1.6, 7.7, -19.4, 2.6]]) {
    for (let k = 0; k < Math.round(3 + 3 * scale); k++) spray(leaves.near, x + r.range(-0.35, 0.35), y + r.range(-0.25, 0.25), z + r.range(-0.4, 0.4), yaw + r.range(-0.7, 0.7), r.range(-0.1, 0.3), r.range(0.6, 1.2), 0.30, 10, 0.6);
  }

  /* large foreground sprays: one hanging in from the top, one rising at the bottom */
  const front = [];
  for (const [x, y, z, yaw, pitch, len, size, n] of [
    [-1.95, 3.30, -3.9, 0.15, -0.10, 1.35, 0.33, 14], [-1.90, 3.12, -4.0, -0.25, -0.35, 1.15, 0.31, 13], [-1.75, 2.86, -4.2, 0.35, -0.15, 0.95, 0.29, 12],
    [-2.05, 3.62, -4.3, -0.10, 0.05, 1.55, 0.33, 15], [-2.45, 2.45, -4.8, 0.20, -0.2, 0.9, 0.30, 10], [-1.55, 3.40, -4.5, 0.5, -0.2, 1.1, 0.36, 12],
    [-1.95, 0.22, -2.9, 0.10, 0.62, 0.70, 0.38, 11], [-1.70, 0.10, -3.1, -0.35, 0.35, 0.70, 0.35, 11], [-2.10, 0.45, -3.3, 0.55, 0.45, 0.75, 0.36, 11],
    [-1.75, 0.10, -3.7, 0.25, 0.55, 0.75, 0.32, 10], [-2.05, 0.65, -4.4, -0.15, 0.30, 0.95, 0.32, 11], [-1.60, 0.00, -2.75, 0.75, 0.15, 0.55, 0.38, 10],
    [-2.35, 0.85, -3.6, 0.05, 0.75, 0.80, 0.34, 11], [-1.95, 0.35, -5.0, 0.30, 0.60, 0.90, 0.30, 11], [-2.30, 0.30, -5.6, 0.10, 0.80, 1.00, 0.30, 12],
    [2.2, 0.35, -5.6, 2.7, 0.6, 0.8, 0.22, 9], [2.6, 0.5, -6.4, 3.0, 0.4, 0.9, 0.22, 10], [2.45, 0.6, -7.5, 2.9, 0.7, 0.9, 0.2, 10],
  ]) spray(front, x, y, z, yaw, pitch, len, size, n, 0.9);

  /* sasa and wet undergrowth on both banks */
  const under = Math.round(2600 * scale * (0.5 + q.density * 0.5));
  for (let i = 0; i < under; i++) {
    const z = -3.2 - Math.pow(r(), 1.35) * 30;
    const side = r() < 0.58 ? -1 : 1;
    const x = pathX(z) + side * (1.35 + Math.pow(r(), 1.7) * (3.5 + -z * 0.42));
    const near = z > -13;
    const tall = r.range(0.05, 0.55) * (Math.abs(x - pathX(z)) > 2.2 ? 1.5 : 0.8);
    const s = near ? r.range(0.16, 0.30) : r.range(0.26, 0.42);
    spray(near ? leaves.near : leaves.far, x, groundY(x, z) + tall * 0.4, z, r() * 6.283, r.range(0.35, 1.25), 0.25 + tall, s, near ? 7 : 5, 1.1);
  }

  const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

  /* ---- upload ---- */
  const addCulmMesh = (set, radial) => {
    const g = culmGeometry(NODES, radial);
    g.setAttribute('aBase', inst(set[0], 4));
    g.setAttribute('aShape', inst(set[1], 4));
    g.instanceCount = set[0].length / 4;
    group.add(mesh(g, shader(uniforms, culmVert(NODES), culmFrag)));
  };
  addCulmMesh(culms.near, q.radial);
  addCulmMesh(culms.far, Math.max(5, Math.round(q.radial * 0.45)));

  const leafMat = shader(uniforms, leafVert, leafFrag, { side: THREE.DoubleSide });
  const addLeaves = (list, rows) => {
    const at = new Float32Array(list.length * 4), dir = new Float32Array(list.length * 4), face = new Float32Array(list.length * 4);
    list.forEach((l, i) => { at.set(l.slice(0, 4), i * 4); dir.set(l.slice(4, 8), i * 4); face.set(l.slice(8, 12), i * 4); });
    const g = leafGeometry(rows);
    g.setAttribute('aAt', new THREE.InstancedBufferAttribute(at, 4));
    g.setAttribute('aDir', new THREE.InstancedBufferAttribute(dir, 4));
    g.setAttribute('aFace', new THREE.InstancedBufferAttribute(face, 4));
    g.instanceCount = list.length;
    group.add(mesh(g, leafMat));
  };
  addLeaves(front, 5);
  addLeaves(shuffle(leaves.near), q.fineLeaves ? 5 : 3);
  addLeaves(shuffle(leaves.far), 3);

  {
    const g = twigGeometry();
    g.setAttribute('aFrom', inst(twigs.flatMap((t) => t.slice(0, 4)), 4));
    g.setAttribute('aTo', inst(twigs.flatMap((t) => t.slice(4, 8)), 4));
    g.instanceCount = twigs.length;
    group.add(mesh(g, shader(uniforms, twigVert, twigFrag)));
  }

  group.add(mesh(groundGeometry(q.ground), shader(uniforms, groundVert, groundFrag)));

  const rockMat = shader(uniforms, rockVert, rockFrag);
  const shapes = [3, 8, 21].map((s) => rockGeometry(q.fineLeaves ? 7 : 4, s));
  for (const [i, x, z, sx, sy, sz, rot] of [
    [0, -2.05, -6.7, 0.95, 0.62, 0.70, 0.4], [1, -1.55, -8.6, 0.55, 0.36, 0.50, 1.9], [2, -2.6, -5.0, 0.62, 0.42, 0.55, 2.7],
    [1, 1.75, -7.6, 0.70, 0.45, 0.62, 0.9], [2, 2.35, -6.3, 0.85, 0.62, 0.80, 4.1], [0, 1.65, -10.4, 0.42, 0.28, 0.45, 5.0],
    [2, -1.75, -11.4, 0.5, 0.34, 0.45, 3.3], [1, 1.75, -14.2, 0.45, 0.3, 0.4, 2.2], [0, -1.7, -15.8, 0.42, 0.28, 0.42, 0.2],
    [2, -0.55, -3.7, 0.42, 0.10, 0.36, 1.2], [0, 0.75, -4.6, 0.48, 0.11, 0.40, 2.2], [1, 0.1, -6.2, 0.5, 0.10, 0.42, 0.7], [2, 0.95, -8.2, 0.4, 0.10, 0.36, 3.7],
  ]) {
    const m = new THREE.Mesh(shapes[i], rockMat);
    m.position.set(x, groundY(x, z) + sy * 0.12, z);
    m.scale.set(sx, sy, sz); m.rotation.y = rot;
    m.updateMatrix(); m.matrixAutoUpdate = false;
    group.add(m);
  }

  if (q.rain) {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, -1, 1, 0, 1, 1, 0], 3));
    g.setIndex([0, 1, 2, 2, 1, 3]);
    const d = [];
    for (let i = 0; i < q.rain; i++) { const z = -2.2 - Math.pow(r(), 0.8) * 20; d.push(r.range(-0.95, 0.5) * -z * 1.05, r(), z, r()); }
    g.setAttribute('aDrop', inst(d, 4));
    g.instanceCount = q.rain;
    const m = mesh(g, shader(uniforms, rainVert, rainFrag, { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, depthWrite: false, side: THREE.DoubleSide }));
    m.renderOrder = 5;
    group.add(m);
  }

  group.userData.counts = { culms: (culms.near[0].length + culms.far[0].length) / 4, leaves: front.length + leaves.near.length + leaves.far.length, twigs: twigs.length };
  group.userData.dispose = () => {
    group.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } });
  };
  return group;
}
