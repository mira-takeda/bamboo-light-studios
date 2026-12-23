import * as THREE from 'three';

/* A small workshop for hard-surface drawing. Parts are merged into one mesh, and each
   vertex remembers its own local surface so panel lines follow the part, not the world. */

export function rng(seed) {
  let s = seed >>> 0;
  const f = () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  f.range = (a, b) => a + (b - a) * f();
  f.pick = (l) => l[Math.floor(f() * l.length)];
  return f;
}
// pigment = how much light a wash absorbs, so colours mix the way glazes do
const pig = (hex) => { const c = parseInt(hex.slice(1), 16); return [c >> 16, (c >> 8) & 255, c & 255].map((v) => -Math.log(Math.max(0.03, Math.pow(v / 255, 2.2)))); };
export const PIGMENT = {
  hull: pig('#dfe3e2'), pale: pig('#c9d3d6'), steel: pig('#93a4ae'), dark: pig('#5c6b78'), frame: pig('#77858c'), ink: pig('#39434f'),
  red: pig('#dd5a3c'), teal: pig('#5e98a3'), ochre: pig('#dfb262'), sand: pig('#d9c9a8'), glass: pig('#7fbecb'), coat: pig('#e6d9b8'), leaf: pig('#8fae6a'), rose: pig('#dcaaa0'), warm: pig('#ffd98f'),
};

export class Kit {
  constructor(seed = 1) { this.r = rng(seed); this.out = { position: [], normal: [], pig: [], info: [], loc: [], ln: [] }; this.m = new THREE.Matrix4(); this.stack = []; this.id = 1; }
  save() { this.stack.push(this.m.clone()); return this; }
  restore() { this.m = this.stack.pop(); return this; }
  at(x, y, z, fn, { rx = 0, ry = 0, rz = 0, s = 1 } = {}) {
    this.save();
    this.m.multiply(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), Array.isArray(s) ? new THREE.Vector3(...s) : new THREE.Vector3(s, s, s)));
    fn(this); return this.restore();
  }
  both(fn) { fn(this, 1); this.save(); this.m.multiply(new THREE.Matrix4().makeScale(-1, 1, 1)); fn(this, -1); return this.restore(); }

  /* c pigment, p panel size in metres (0 plain, below 0 building windows), g glow */
  add(geo, { c = 'hull', p = 0, g = 0, shape = null, round = null } = {}) {
    const src = geo.index ? geo.toNonIndexed() : geo, P = src.attributes.position, N = src.attributes.normal, U = src.attributes.uv;
    const nm = new THREE.Matrix3().getNormalMatrix(this.m), v = new THREE.Vector3(), n = new THREE.Vector3(), o = this.out, col = typeof c === 'string' ? PIGMENT[c] : c, id = (this.id++ * 0.6180339) % 1;
    if (shape) { for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i); shape(v); P.setXYZ(i, v.x, v.y, v.z); } src.computeVertexNormals(); }
    for (let i = 0; i < P.count; i++) {
      v.fromBufferAttribute(P, i); n.fromBufferAttribute(N, i);
      if (round) { o.loc.push(U.getX(i) * round[0], U.getY(i) * round[1], 0); o.ln.push(0, 0, 1); } else { o.loc.push(v.x, v.y, v.z); o.ln.push(n.x, n.y, n.z); }
      v.applyMatrix4(this.m); n.applyMatrix3(nm).normalize();
      o.position.push(v.x, v.y, v.z); o.normal.push(n.x, n.y, n.z); o.pig.push(...col); o.info.push(id, p, g, 0);
    }
    return this;
  }
  // chamfered box centred on x/z, standing on y
  box(w, h, d, o = {}) {
    const b = Math.min(o.b ?? 0.08, w / 3, h / 3, d / 3), x = w / 2 - b, y = h - b;
    const s = new THREE.Shape([[-x, 0], [x, 0], [w / 2, b], [w / 2, y], [x, h], [-x, h], [-w / 2, y], [-w / 2, b]].map((p) => new THREE.Vector2(...p)));
    const g = new THREE.ExtrudeGeometry(s, { depth: Math.max(0.001, d - 2 * b), bevelEnabled: b > 0.012, bevelThickness: b, bevelSize: b * 0.6, bevelOffset: -b * 0.6, bevelSegments: 1 });
    g.translate(0, 0, -(d / 2 - b)); return this.add(g, o);
  }
  // side profile [z, y] given thickness along x
  slab(profile, w, o = {}) {
    const b = o.b ?? 0.08, g = new THREE.ExtrudeGeometry(new THREE.Shape(profile.map(([z, y]) => new THREE.Vector2(z, y))), { depth: Math.max(0.001, w - 2 * b), bevelEnabled: b > 0, bevelThickness: b, bevelSize: b, bevelOffset: -b, bevelSegments: 1 });
    g.translate(0, 0, -(w / 2 - b)); g.rotateY(-Math.PI / 2); return this.add(g, o);
  }
  // front profile [x, y] given thickness along z
  plate(profile, d, o = {}) {
    const b = o.b ?? 0.05, g = new THREE.ExtrudeGeometry(new THREE.Shape(profile.map(([x, y]) => new THREE.Vector2(x, y))), { depth: Math.max(0.001, d - 2 * b), bevelEnabled: b > 0, bevelThickness: b, bevelSize: b, bevelOffset: -b, bevelSegments: 1 });
    g.translate(0, 0, -(d / 2 - b)); return this.add(g, o);
  }
  // cylinder along axis, centred
  cyl(r, h, o = {}) {
    const g = new THREE.CylinderGeometry(o.r2 ?? r, r, h, o.seg ?? 24, 1, !!o.open), uv = [r * 6.283, h];
    if (o.axis === 'x') g.rotateZ(Math.PI / 2); if (o.axis === 'z') g.rotateX(Math.PI / 2);
    return this.add(g, { ...o, round: uv });
  }
  // stepped joint: a drum with rings and a capped hub
  drum(r, h, o = {}) {
    const ax = o.axis ?? 'x', t = (k) => (ax === 'x' ? [k, 0, 0] : ax === 'z' ? [0, 0, k] : [0, k, 0]);
    this.cyl(r, h, { c: 'steel', ...o, axis: ax });
    for (const s of [-1, 1]) this.at(...t(s * h * 0.5), () => { this.cyl(r * 0.78, 0.10, { c: 'dark', axis: ax }); this.cyl(r * 0.52, 0.20, { c: o.hub ?? 'hull', axis: ax }); this.cyl(r * 0.20, 0.30, { c: 'ink', axis: ax, seg: 12 }); });
    return this;
  }
  tube(pts, r, o = {}) {
    const c = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), false, 'catmullrom', o.t ?? 0.5), L = c.getLength();
    return this.add(new THREE.TubeGeometry(c, o.n ?? Math.max(8, Math.round(pts.length * 7)), r, o.seg ?? 7), { c: 'ink', ...o, round: [L, r * 6.283] });
  }
  hang(a, b, sag, r, o) { const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - sag, (a[2] + b[2]) / 2]; const q = (p, k) => [p[0] + (m[0] - p[0]) * k, p[1] + (m[1] - p[1]) * (1 - (1 - k) ** 2), p[2] + (m[2] - p[2]) * k]; return this.tube([a, q(a, 0.5), m, q(b, 0.5), b], r, o); }
  ring(R, r, o = {}) { const g = new THREE.TorusGeometry(R, r, 8, o.seg ?? 40); if (o.axis === 'y') g.rotateX(Math.PI / 2); if (o.axis === 'x') g.rotateY(Math.PI / 2); return this.add(g, { c: 'steel', ...o, round: [R * 6.283, r * 6.283] }); }
  ball(r, o = {}) { return this.add(new THREE.SphereGeometry(r, o.seg ?? 32, o.rows ?? 20), { ...o, round: [r * 6.283, r * 3.14] }); }
  bar(a, b, w, o = {}) { // square section between two points
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), L = d.length();
    const g = new THREE.BoxGeometry(w, L, o.d ?? w); g.translate(0, L / 2, 0); this.save();
    this.m.multiply(new THREE.Matrix4().compose(A, new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()), new THREE.Vector3(1, 1, 1)));
    this.add(g, { c: 'frame', ...o }); return this.restore();
  }
  // braced lattice column
  truss(w, h, step, o = {}) {
    const k = w / 2, t = o.t ?? w * 0.09, P = [[-k, -k], [k, -k], [k, k], [-k, k]];
    for (const [x, z] of P) this.bar([x, 0, z], [x, h, z], t * 1.4, o);
    for (let y = 0, i = 0; y < h - 0.01; y += step, i++) for (let e = 0; e < 4; e++) {
      const a = P[e], b = P[(e + 1) % 4], y1 = Math.min(h, y + step);
      this.bar([a[0], y, a[1]], [b[0], y, b[1]], t, o);
      i % 2 ? this.bar([a[0], y, a[1]], [b[0], y1, b[1]], t * 0.7, o) : this.bar([b[0], y, b[1]], [a[0], y1, a[1]], t * 0.7, o);
    }
    return this;
  }
  // small machinery scattered over a w × h face looking along +z
  greeble(w, h, n, o = {}) {
    const r = this.r;
    for (let i = 0; i < n; i++) {
      const a = r.range(0.05, 0.22) * (o.s ?? 1), b = r.range(0.05, 0.34) * (o.s ?? 1), x = r.range(-w / 2 + a, w / 2 - a), y = r.range(0, Math.max(0.01, h - b)), t = r();
      const c = o.c ?? r.pick(['steel', 'dark', 'frame', 'pale', 'steel', 'ochre']);
      this.at(x, y, 0, () => {
        if (t < 0.55) this.box(a * 2, b, r.range(0.06, 0.2) * (o.s ?? 1), { c, b: 0.015 });
        else if (t < 0.75) this.at(0, 0, 0.05, () => this.cyl(a * 0.7, 0.12, { c, axis: 'z', seg: 12 }));
        else this.tube([[0, 0, 0], [0, 0.02, 0.1], [0, b, 0.12], [r.range(-0.3, 0.3), b + r.range(0.1, 0.5), 0.1], [r.range(-0.4, 0.4), b + 0.5, 0]], 0.022 * (o.s ?? 1), { c: 'ink', seg: 5, n: 10 });
      });
    }
    return this;
  }
  rail(a, b, o = {}) { // handrail between two floor points
    const L = Math.hypot(b[0] - a[0], b[2] - a[2]), n = Math.max(1, Math.round(L / 1.1)), t = 0.035;
    for (let i = 0; i <= n; i++) { const k = i / n, p = [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]; this.bar(p, [p[0], p[1] + 1.05, p[2]], t, o); }
    for (const h of [0.55, 1.05]) this.bar([a[0], a[1] + h, a[2]], [b[0], b[1] + h, b[2]], t, o);
    return this;
  }
  // bring in the sculpted figure
  figure(geo, tints) {
    const g = geo.toNonIndexed(), P = g.attributes.position, N = g.attributes.normal, T = g.attributes.tint, v = new THREE.Vector3(), n = new THREE.Vector3(), nm = new THREE.Matrix3().getNormalMatrix(this.m), o = this.out;
    for (let i = 0; i < P.count; i++) {
      v.fromBufferAttribute(P, i).applyMatrix4(this.m); n.fromBufferAttribute(N, i).applyMatrix3(nm).normalize();
      o.position.push(v.x, v.y, v.z); o.normal.push(n.x, n.y, n.z); o.pig.push(...tints(T.getX(i), T.getY(i), T.getZ(i))); o.info.push((T.getX(i) * 7.3 + 0.1) % 1, 0, 0, 0); o.loc.push(0, 0, 0); o.ln.push(0, 0, 1);
    }
    return this;
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    for (const [k, n] of [['position', 3], ['normal', 3], ['pig', 3], ['info', 4], ['loc', 3], ['ln', 3]]) g.setAttribute(k, new THREE.Float32BufferAttribute(this.out[k], n));
    this.out = null; return g;
  }
}
