import * as THREE from 'three';
import { FIGURE, SLIT, groundY, LIGHT_GLSL } from './common.js';

/* The investigator, seen from behind. Every volume is original and built here:
   stacked ellipses for the coat, swept tubes for limbs, a soft box for the pack. */

const COAT = [0.55, 0.475, 0.345], PACK = [0.255, 0.265, 0.225], STRAP = [0.085, 0.09, 0.082],
  DARK = [0.045, 0.050, 0.052], BOOT = [0.040, 0.036, 0.032], HAT = [0.105, 0.115, 0.115], SKIN = [0.36, 0.24, 0.17], RED = [0.62, 0.10, 0.045];

class Sculpt {
  constructor() { this.p = []; this.c = []; this.g = []; this.i = []; }
  get n() { return this.p.length / 3; }
  // rings: [{c:[x,y,z], a, b, (fold)}] ellipses with half-widths a (side) and b (depth); axis vectors default to horizontal
  loft(rings, seg, color, gloss, { shape = 2, fold = 0, folds = 7, phase = 0, u = [1, 0, 0], v = [0, 0, 1], cap = true } = {}) {
    const base = this.n;
    rings.forEach((r, j) => {
      const U = r.u || u, W = r.v || v;
      for (let k = 0; k < seg; k++) {
        const t = (k / seg) * Math.PI * 2;
        const ct = Math.cos(t), st = Math.sin(t);
        const e = 2 / shape;
        let x = Math.sign(ct) * Math.abs(ct) ** e * r.a, z = Math.sign(st) * Math.abs(st) ** e * r.b;
        const f = 1 + (r.f ?? 0) * fold * (Math.sin(t * folds + phase + j * 0.13) + 0.5 * Math.sin(t * (folds * 2 + 1) + j * 0.31));
        x *= f; z *= f;
        this.p.push(r.c[0] + U[0] * x + W[0] * z, r.c[1] + U[1] * x + W[1] * z, r.c[2] + U[2] * x + W[2] * z);
        this.c.push(...(r.color || color)); this.g.push(gloss);
      }
    });
    for (let j = 0; j < rings.length - 1; j++) for (let k = 0; k < seg; k++) {
      const a = base + j * seg + k, b = base + j * seg + (k + 1) % seg;
      this.i.push(a, a + seg, b, b, a + seg, b + seg);
    }
    if (cap) for (const j of [0, rings.length - 1]) {
      const c = this.n, r = rings[j];
      this.p.push(...r.c); this.c.push(...(r.color || color)); this.g.push(gloss);
      for (let k = 0; k < seg; k++) {
        const a = base + j * seg + k, b = base + j * seg + (k + 1) % seg;
        j ? this.i.push(a, c, b) : this.i.push(a, b, c);
      }
    }
  }
  tube(points, radii, seg, color, gloss, opt = {}) {
    const P = points.map((p) => new THREE.Vector3(...p));
    const rings = P.map((p, i) => {
      const d = P[Math.min(i + 1, P.length - 1)].clone().sub(P[Math.max(i - 1, 0)]).normalize();
      const u = new THREE.Vector3(0, 0, 1).cross(d);
      if (u.lengthSq() < 0.01) u.set(1, 0, 0); u.normalize();
      const v = d.clone().cross(u);
      return { c: p.toArray(), a: radii[i], b: radii[i] * (opt.flat ?? 1), u: u.toArray(), v: v.toArray(), f: 1 };
    });
    this.loft(rings, seg, color, gloss, opt);
  }
  ball(c, a, b, h, seg, color, gloss, from = -1, to = 1) {
    const rings = [];
    for (let j = 0; j <= 9; j++) {
      const y = from + (to - from) * (j / 9), s = Math.sqrt(Math.max(0.0004, 1 - y * y));
      rings.push({ c: [c[0], c[1] + y * h, c[2]], a: a * s, b: b * s });
    }
    this.loft(rings, seg, color, gloss);
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('tint', new THREE.Float32BufferAttribute(this.c, 3));
    g.setAttribute('gloss', new THREE.Float32BufferAttribute(this.g, 1));
    g.setIndex(this.i);
    g.computeVertexNormals();
    return g;
  }
}

export function buildFigure(uniforms, q) {
  const s = new Sculpt(), N = q.fineLeaves ? 40 : 24;
  // +z faces the camera, so the back of the person is +z. Weight rests on the right leg.

  // legs and boots
  s.tube([[0.105, 0.06, 0.0], [0.108, 0.30, 0.015], [0.10, 0.52, 0.0], [0.085, 0.80, 0]], [0.058, 0.066, 0.078, 0.095], 14, DARK, 0.4, { fold: 0.05, folds: 3 });
  s.tube([[-0.135, 0.06, -0.05], [-0.128, 0.30, -0.035], [-0.11, 0.52, -0.02], [-0.085, 0.80, 0]], [0.057, 0.065, 0.077, 0.095], 14, DARK, 0.4, { fold: 0.05, folds: 3, phase: 2 });
  for (const [x, z, yaw] of [[0.112, -0.015, 0.16], [-0.145, -0.07, -0.26]]) {
    const cx = Math.cos(yaw), sx = Math.sin(yaw);
    const o = { u: [cx, 0, sx], v: [-sx, 0, cx], shape: 2.6 };
    s.loft([{ c: [x, -0.01, z - 0.045], a: 0.058, b: 0.142 }, { c: [x, 0.03, z - 0.045], a: 0.060, b: 0.145 }, { c: [x, 0.075, z - 0.03], a: 0.055, b: 0.115 }, { c: [x, 0.12, z], a: 0.056, b: 0.072 }, { c: [x, 0.25, z + 0.005], a: 0.064, b: 0.072 }, { c: [x, 0.262, z + 0.005], a: 0.055, b: 0.064 }], 18, BOOT, 0.7, o);
  }

  // raincoat: narrow shoulders, long A-line, hem heavier on one side
  const coat = [
    [0.360, 0.292, 0.235, 1.2, 0.024], [0.374, 0.298, 0.240, 1.2, 0.024], [0.50, 0.280, 0.224, 1.05, 0.018], [0.66, 0.254, 0.202, 0.85, 0.012],
    [0.82, 0.228, 0.180, 0.6, 0.007], [0.96, 0.206, 0.162, 0.4, 0.003], [1.05, 0.198, 0.156, 0.3, 0], [1.18, 0.205, 0.158, 0.18, 0],
    [1.30, 0.212, 0.154, 0.12, 0], [1.385, 0.206, 0.138, 0.05, 0], [1.435, 0.176, 0.118, 0, 0], [1.468, 0.112, 0.094, 0, 0], [1.49, 0.082, 0.080, 0, 0],
  ];
  s.loft(coat.map(([y, a, b, f, dx]) => ({ c: [dx, y, 0], a, b, f })), N * 2, COAT, 0.52, { shape: 2.25, fold: 0.062, folds: 8, phase: 0.7 });
  // shoulder cape and back vent seam
  s.loft([[1.175, 0.220, 0.172, 0.5], [1.19, 0.222, 0.174, 0.4], [1.30, 0.224, 0.165, 0.2], [1.392, 0.213, 0.146, 0], [1.442, 0.178, 0.122, 0], [1.47, 0.114, 0.096, 0]].map(([y, a, b, f]) => ({ c: [0, y, 0.004], a, b, f })), N * 2, COAT, 0.52, { shape: 2.25, fold: 0.05, folds: 6, phase: 2.1, cap: false });

  // sleeves with cuffs, hands almost lost in them
  s.tube([[0.178, 1.385, 0], [0.228, 1.26, 0.012], [0.254, 1.08, 0.006], [0.268, 0.95, -0.022], [0.278, 0.835, -0.052], [0.279, 0.815, -0.056]], [0.068, 0.067, 0.060, 0.058, 0.062, 0.052], 18, COAT, 0.52, { fold: 0.075, folds: 3, phase: 1 });
  s.tube([[-0.178, 1.385, 0], [-0.229, 1.26, 0.006], [-0.258, 1.09, -0.012], [-0.270, 0.96, -0.050], [-0.268, 0.85, -0.092], [-0.267, 0.832, -0.098]], [0.068, 0.067, 0.060, 0.058, 0.062, 0.052], 18, COAT, 0.52, { fold: 0.075, folds: 3, phase: 3 });
  s.ball([0.280, 0.775, -0.062], 0.036, 0.042, 0.062, 12, DARK, 0.4);
  s.ball([-0.265, 0.79, -0.106], 0.036, 0.042, 0.062, 12, DARK, 0.4);

  // hood fallen back between the shoulders
  s.loft([[1.395, 0.128, 0.060, 0.092], [1.42, 0.150, 0.086, 0.088], [1.458, 0.150, 0.092, 0.066], [1.492, 0.126, 0.090, 0.034], [1.512, 0.100, 0.084, 0.010], [1.520, 0.086, 0.076, 0.0]].map(([y, a, b, z]) => ({ c: [0, y, z], a, b, f: 1 })), N, COAT, 0.5, { fold: 0.04, folds: 4 });

  // neck, head slightly lifted towards the light, knitted cap
  s.tube([[0, 1.46, 0.002], [0, 1.56, -0.012]], [0.052, 0.050], 12, SKIN, 0.2);
  s.ball([0.004, 1.632, -0.022], 0.074, 0.090, 0.108, 22, SKIN, 0.2);
  s.ball([0.004, 1.640, -0.012], 0.087, 0.101, 0.112, 26, HAT, 0.08, -0.12, 1);
  s.loft([[1.612, 0.086, 0.100], [1.618, 0.0935, 0.108], [1.652, 0.0945, 0.109], [1.662, 0.088, 0.102]].map(([y, a, b]) => ({ c: [0.004, y, -0.012], a, b, f: 1 })), 30, HAT, 0.08, { fold: 0.02, folds: 13, cap: false });

  // backpack: body, lid, pocket, side pockets, bedroll, loose straps
  const box = (cx, y0, y1, a, z, b, col, sh = 4.2, g = 0.42) => {
    const h = y1 - y0, e = Math.min(0.05, h * 0.3);
    s.loft([[y0, 0.80, 0.72], [y0 + e * 0.4, 0.95, 0.93], [y0 + e, 1, 1], [y0 + h * 0.5, 1.02, 1.05], [y1 - e, 0.985, 1], [y1 - e * 0.4, 0.93, 0.92], [y1, 0.76, 0.7]].map(([y, ka, kb]) => ({ c: [cx, y, z], a: a * ka, b: b * kb, f: 1 })), 28, col, g, { shape: sh, fold: 0.012, folds: 5 });
  };
  box(0, 0.925, 1.345, 0.158, 0.225, 0.086, PACK);
  box(0, 1.300, 1.412, 0.166, 0.222, 0.100, PACK.map((v) => v * 1.18), 3.6);
  box(0, 0.955, 1.150, 0.112, 0.312, 0.036, PACK.map((v) => v * 0.9), 4.5);
  box(0.176, 0.945, 1.120, 0.034, 0.225, 0.058, PACK.map((v) => v * 0.82), 3);
  box(-0.176, 0.945, 1.120, 0.034, 0.225, 0.058, PACK.map((v) => v * 0.82), 3);
  s.tube([[-0.205, 0.882, 0.236], [-0.19, 0.882, 0.236], [0.19, 0.882, 0.236], [0.205, 0.882, 0.236]], [0.044, 0.058, 0.058, 0.044], 18, [0.15, 0.165, 0.155], 0.3);
  for (const x of [-0.082, 0.082]) {
    s.tube([[x, 0.86, 0.300], [x, 1.00, 0.352], [x, 1.16, 0.350], [x, 1.33, 0.328], [x, 1.418, 0.235], [x * 0.95, 1.425, 0.12]], [0.011, 0.011, 0.011, 0.011, 0.011, 0.011], 6, STRAP, 0.4);
    s.tube([[x * 1.4, 1.40, 0.10], [x * 1.75, 1.452, 0.02], [x * 1.75, 1.40, -0.10]], [0.022, 0.022, 0.022], 8, STRAP, 0.4, { flat: 0.4 });
  }
  s.tube([[0.082, 0.87, 0.30], [0.088, 0.78, 0.292], [0.081, 0.68, 0.282]], [0.010, 0.009, 0.006], 5, STRAP, 0.4);
  // the one note of vermilion: a marker ribbon tied to the pack
  s.tube([[-0.082, 1.02, 0.362], [-0.088, 0.965, 0.374], [-0.080, 0.90, 0.368], [-0.093, 0.845, 0.362]], [0.013, 0.017, 0.016, 0.010], 6, RED, 0.2, { flat: 0.35 });

  const mat = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      attribute vec3 tint; attribute float gloss;
      uniform float uTime;
      varying vec3 vP, vN, vC, vO; varying float vG;
      void main() {
        vec3 p = position;
        float breath = sin(uTime * 1.15) * 0.5 + 0.5;
        p.z += breath * 0.006 * smoothstep(0.9, 1.3, p.y);
        p.y += breath * 0.0035 * smoothstep(0.9, 1.3, p.y);
        float hem = smoothstep(1.0, 0.5, p.y) * step(0.34, p.y) * step(length(tint - vec3(0.55, 0.475, 0.345)), 0.01);
        p.x += sin(uTime * 0.9 + p.z * 5.0) * 0.010 * hem;
        vec4 w = modelMatrix * vec4(p, 1.0);
        vP = w.xyz; vO = position; vN = mat3(modelMatrix) * normal; vC = tint; vG = gloss;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: LIGHT_GLSL + /* glsl */ `
      varying vec3 vP, vN, vC, vO; varying float vG;
      void main() {
        vec3 V = normalize(cameraPosition - vP);
        vec3 N = normalize(vN);
        if (dot(N, V) < 0.0) N = -N;
        vec4 n = texture2D(uNoise, vec2(atan(vO.z, vO.x) * 0.32, vO.y * 0.55));
        vec3 a = vC * (0.72 + 0.5 * n.r);
        a *= mix(0.62, 1.0, smoothstep(0.34, 0.95, vO.y));
        N = normalize(N + (vec3(n.g, n.r, n.g) - 0.5) * 0.22);
        // this surface is what throws the shadow, so undo figureShadow by lighting it directly
        vec3 c = surface(vP, N, V, a, vG, 0.0);
        vec3 L = slitPoint(vP) - vP; float d2 = dot(L, L); L *= inversesqrt(d2);
        float edge = pow(1.0 - max(dot(N, V), 0.0), 2.2);
        c += SLIT_COL * uGlow * (max(dot(N, L), 0.0) * 0.55 + edge * smoothstep(-0.45, 0.6, dot(N, L)) * 0.9) * a * 2.2;
        c += SLIT_COL * uGlow * edge * smoothstep(-0.2, 0.7, dot(N, L)) * 0.16;
        // enough moonlight on the back of the coat to read the silhouette
        c += a * vec3(0.135, 0.132, 0.115) * (0.35 + 0.65 * max(dot(N, normalize(vec3(0.45, 0.65, 0.6))), 0.0));
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  const m = new THREE.Mesh(s.geometry(), mat);
  m.position.set(FIGURE.x, groundY(FIGURE.x, FIGURE.z) + 0.005, FIGURE.z);
  m.rotation.y = Math.atan2(FIGURE.x - SLIT.x, FIGURE.z - SLIT.z) * 0.6 + 0.10;
  m.scale.setScalar(1.06);
  m.frustumCulled = false;
  return m;
}

export function buildSlit(uniforms) {
  const g = new THREE.PlaneGeometry(1, 1);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: true,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: LIGHT_GLSL + /* glsl */ `
      varying vec2 vUv;
      void main() {
        float y = vUv.y * 2.0 - 1.0;
        float taper = pow(max(1.0 - y * y, 0.0), 0.55);
        float x = abs(vUv.x * 2.0 - 1.0) / max(taper, 0.02);
        float core = 1.0 - smoothstep(0.35, 1.0, x);
        if (core < 0.02) discard;
        float shimmer = 0.94 + 0.06 * sin(uTime * 1.7 + vUv.y * 9.0);
        gl_FragColor = vec4(mix(SLIT_COL, vec3(1.0, 0.93, 0.78), 0.65) * 15.0 * uGlow * core * shimmer, 1.0);
      }`,
  }));
  m.position.set(SLIT.x, (SLIT.y0 + SLIT.y1) / 2, SLIT.z);
  m.scale.set(0.105, SLIT.y1 - SLIT.y0, 1);
  m.frustumCulled = false;
  return m;
}
