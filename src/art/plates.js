import * as THREE from 'three';
import { Kit, PIGMENT, rng } from './kit.js';
import { personGeometry } from './person.js';

/* One technical plate per project. How finished a plate is says how finished the work is:
   working things are fully painted, open research is half painted. */

const camera = (from, to, fov, aspect) => { const c = new THREE.PerspectiveCamera(fov, aspect, 0.1, 320); c.position.set(...from); c.lookAt(...to); c.updateMatrixWorld(); c.updateProjectionMatrix(); return c; };
const people = (a, b) => a > 0.5 && b < 0.3 ? PIGMENT.red : a > 0.4 ? PIGMENT.coat : a > 0.3 ? PIGMENT.rose : a > 0.2 ? PIGMENT.teal : PIGMENT.ink;

/* A small walker crossing the board of an ordinary computer, carrying a shape it has learned */
function learner() {
  const k = new Kit(7), r = k.r;
  k.at(0, -0.3, 0, () => k.box(17, 0.3, 13, { c: 'teal', p: 1.3, b: 0.03 }));
  k.at(-0.2, 0, 0.2, () => { k.box(5.6, 0.22, 5.6, { c: 'sand', p: 0.7, b: 0.03 }); k.at(0, 0.22, 0, () => k.box(4.3, 0.22, 4.3, { c: 'steel', p: 0, b: 0.12 })); for (let i = 0; i < 22; i++) k.both((_, s) => k.at(2.95, 0, -2.6 + i * 0.247, () => k.box(0.3, 0.12, 0.09, { c: 'ochre', b: 0 }))); });
  for (let i = 0; i < 4; i++) k.at(4.7 + i * 0.62, 0, -0.6, () => { k.box(0.34, 0.5, 8.6, { c: 'ink', b: 0.03 }); k.at(0, 0.3, 0, () => k.box(0.1, 1.5, 8.2, { c: 'leaf', p: 0.8, b: 0.01 })); for (let j = 0; j < 7; j++) k.at(-0.1, 0.65, -3.4 + j * 1.13, () => k.box(0.12, 0.8, 0.8, { c: 'ink', b: 0.01 })); });
  k.at(-1.0, 0, -4.7, () => { k.box(5.2, 0.5, 1.8, { c: 'dark' }); for (let i = 0; i < 17; i++) k.at(-2.4 + i * 0.3, 0.5, 0, () => k.box(0.09, 1.5, 1.7, { c: 'pale', b: 0.01 })); });
  for (let i = 0; i < 13; i++) k.at(-4.4 - (i % 3) * 1.0, 0, -4.4 + Math.floor(i / 3) * 1.25, () => { const h = r.range(0.7, 1.5); k.at(0, h / 2, 0, () => k.cyl(0.37, h, { c: r.pick(['pale', 'red', 'teal', 'pale']) })); k.at(0, h, 0, () => k.cyl(0.29, 0.06, { c: 'steel' })); });
  for (let i = 0; i < 46; i++) { const x = r.range(-7.4, 4), z = r() < 0.6 ? r.range(3.6, 6) : r.range(-6, -5.8); k.at(x, 0, z, () => k.box(r.range(0.2, 0.75), r.range(0.1, 0.3), r.range(0.15, 0.5), { c: r.pick(['ink', 'sand', 'dark', 'ochre', 'steel']), b: 0.02 })); }
  // the walker
  k.at(-0.15, 0.44, 0.3, () => {
    for (const [s, f] of [[1, 0.32], [-1, -0.36]]) k.at(s * 0.52, 0, f, () => {
      k.slab([[-0.32, 0], [0.46, 0], [0.5, 0.09], [0.12, 0.26], [-0.26, 0.24]], 0.36, { c: 'red', b: 0.03 });
      k.at(0, 0.28, -0.04, () => k.drum(0.13, 0.26, { c: 'dark' })); k.bar([0, 0.3, -0.04], [0, 0.95, -0.20 - f * 0.5], 0.13, { c: 'hull' }); k.bar([0.09, 0.36, 0.04], [0.09, 0.85, -0.1 - f * 0.5], 0.04, { c: 'steel' });
      k.at(0, 0.98, -0.20 - f * 0.5, () => k.drum(0.16, 0.28, { c: 'dark', hub: 'red' })); k.bar([0, 0.98, -0.2 - f * 0.5], [-s * 0.05, 1.5, -f], 0.17, { c: 'pale' });
    });
    k.at(0, 1.42, 0, () => k.box(0.9, 0.24, 0.6, { c: 'steel', p: 0.2, b: 0.05 }));
    k.at(0, 2.32, 0, () => {
      k.ball(0.84, { c: 'hull', p: 0.62 }); k.ring(0.85, 0.035, { axis: 'y', c: 'dark' });
      k.at(0.02, 0.06, 0.66, () => { k.cyl(0.42, 0.34, { c: 'dark', axis: 'z' }); k.at(0, 0, 0.16, () => { k.ring(0.38, 0.05, { c: 'red' }); k.cyl(0.29, 0.12, { c: 'glass', axis: 'z', g: 0.4 }); }); });
      k.at(0.52, 0.42, 0.5, () => k.cyl(0.09, 0.2, { c: 'ink', axis: 'z', seg: 12 }));
      k.at(0, 0.74, -0.1, () => { k.cyl(0.3, 0.16, { c: 'steel' }); k.bar([0.14, 0, 0], [0.3, 0.95, -0.1], 0.025, { c: 'ink' }); k.at(0.3, 0.97, -0.1, () => k.ball(0.055, { c: 'red', seg: 10, rows: 8 })); });
      k.at(0, -0.4, -0.82, () => { k.box(0.9, 0.86, 0.42, { c: 'teal', p: 0.3 }); k.at(0, 0.1, -0.2, () => k.greeble(0.7, 0.6, 5, { s: 0.6 }), { ry: Math.PI }); });
      k.both((_, s) => { k.at(0.86, -0.12, 0.05, () => k.drum(0.19, 0.2, { hub: 'red' })); k.bar([0.95, -0.12, 0.05], [1.0, -0.62, 0.4], 0.12, { c: 'pale' }); k.at(1.0, -0.62, 0.4, () => k.drum(0.12, 0.16)); k.bar([1.0, -0.62, 0.4], [0.62, -0.44, 1.12], 0.11, { c: 'hull' }); k.at(0.55, -0.44, 1.15, () => k.box(0.08, 0.3, 0.26, { c: 'ink', b: 0.02 })); });
      k.at(0, -0.56, 1.2, () => k.box(0.92, 0.6, 0.6, { c: 'ochre', b: 0.04 }));
    });
    k.tube([[0, 2.0, -1.0], [-0.3, 1.2, -1.7], [-1.0, 0.1, -1.9], [-2.3, 0.05, -1.6], [-2.8, 0.1, -3.2], [-1.5, 0.6, -4.2]], 0.05, { c: 'red', n: 50 });
  }, { ry: -0.12 });
  // shapes it already knows
  k.at(-1.9, 0.9, 1.9, () => k.ball(0.46, { c: 'red' })); k.at(2.35, 0.22, -1.7, () => k.box(0.8, 0.8, 0.8, { c: 'teal', b: 0.04 }), { ry: 0.4 }); k.at(2.35, 1.02, -1.7, () => k.add(new THREE.ConeGeometry(0.5, 0.8, 28).translate(0, 0.4, 0), { c: 'ochre' })); k.at(1.4, 0.44, 2.0, () => k.plate([[-0.45, 0], [0.45, 0], [0.45, 0.3], [0.15, 0.3], [0.15, 0.6], [-0.45, 0.6]], 0.45, { c: 'rose', b: 0.02 }), { ry: -0.5 });
  return { geometry: k.geometry(), cam: (a) => camera([-3.9, 4.3, 9.6], [-0.1, 1.5, 0], 37, a), light: [-0.7, 0.75, 0.4], centre: [0, 1, 0], reach: 10, back: [0.02, 0.12, 0.26] };
}

/* A memory machine: one uninterrupted red tape through every cabinet, on and off the sheet */
function archive() {
  const k = new Kit(19), r = k.r, path = [];
  k.at(0, -0.3, 0.6, () => k.box(22, 0.3, 7, { c: 'pale', p: 2.2, b: 0 }));
  const reel = (x, y, R, full) => k.at(x, y, 0.98, () => {
    k.cyl(R * full, 0.18, { c: 'dark', axis: 'z', seg: 56 });
    for (const z of [-0.13, 0.13]) k.at(0, 0, z, () => { k.ring(R, 0.035, { c: 'steel', seg: 64 }); k.cyl(R * 0.3, 0.05, { c: 'pale', axis: 'z' }); for (let i = 0; i < 6; i++) { const a = i * 1.047 + x; k.bar([Math.cos(a) * R * 0.25, Math.sin(a) * R * 0.25, 0], [Math.cos(a) * R, Math.sin(a) * R, 0], 0.13, { c: 'pale', d: 0.035 }); } });
    k.at(0, 0, 0.18, () => { k.cyl(R * 0.17, 0.14, { c: 'red', axis: 'z', seg: 6 }); k.at(0, 0, 0.08, () => k.cyl(R * 0.07, 0.1, { c: 'ink', axis: 'z', seg: 10 })); });
  });
  const roller = (x, y, R = 0.17) => k.at(x, y, 1.0, () => { k.cyl(R, 0.32, { c: 'pale', axis: 'z' }); k.at(0, 0, 0.17, () => k.cyl(R * 0.55, 0.06, { c: 'ink', axis: 'z' })); });
  [-5.0, -1.55, 1.9, 5.35].forEach((x, i) => {
    k.at(x, 0, 0, () => {
      k.box(3.25, 6.7, 1.7, { c: i === 2 ? 'teal' : 'hull', p: 1.4, b: 0.09 });
      k.at(0, 0.25, 0.86, () => { for (let j = 0; j < 3; j++) k.at(0, j * 0.47, 0, () => { k.box(2.7, 0.4, 0.12, { c: 'pale', b: 0.03 }); k.at(0, 0.13, 0.08, () => k.box(0.6, 0.1, 0.09, { c: 'ink', b: 0.01 })); k.at(-1.0, 0.1, 0.08, () => k.box(0.5, 0.18, 0.03, { c: j === i % 3 ? 'red' : 'ochre', b: 0 })); }); });
      k.at(0, 1.9, 0.87, () => { k.box(2.8, 0.75, 0.1, { c: 'dark', b: 0.02 }); for (let j = 0; j < 14; j++) for (let l = 0; l < 3; l++) k.at(-1.2 + j * 0.185, 0.14 + l * 0.2, 0.07, () => k.box(0.1, 0.1, 0.05, { c: r.pick(['pale', 'pale', 'ochre', 'red', 'glass']), b: 0 })); });
      k.at(0, 6.7, 0, () => { k.at(0, 0, 0.1, () => k.greeble(2.6, 0.5, 9, { s: 1.6 })); k.box(1.4, 0.4, 1.1, { c: 'steel', p: 0.3 }); });
    });
    reel(x - 0.72, 5.55, 0.78, 0.62 + 0.09 * i); reel(x + 0.78, 5.55, 0.78, 0.92 - 0.09 * i);
    for (const [a, b] of [[-1.35, 4.15], [-0.62, 3.45], [0, 4.2], [0.62, 3.45], [1.35, 4.15]]) roller(x + a, b);
    k.at(x, 2.95, 1.0, () => { k.box(0.7, 0.34, 0.3, { c: 'steel', p: 0.15, b: 0.03 }); k.at(0, 0.06, 0.16, () => k.box(0.3, 0.2, 0.06, { c: 'red', b: 0.01 })); });
    path.push([x - 1.53, 4.3], [x - 1.5, 5.6], [x - 0.75, 5.55 + 0.76], [x - 0.05, 5.2], [x - 1.15, 4.1], [x - 0.65, 3.27], [x - 0.18, 4.3], [x + 0.18, 4.3], [x + 0.62, 3.27], [x + 1.2, 4.2], [x + 0.1, 5.1], [x + 0.75, 5.55 + 0.76], [x + 1.55, 5.4], [x + 1.52, 4.25]);
  });
  k.tube([[-11, 3.2, 1.08], [-8.5, 3.5, 1.08], ...path.map(([a, b]) => [a, b, 1.13]), [8.4, 3.3, 1.08], [11, 4.4, 1.08]], 0.042, { c: 'red', n: 620, seg: 6, t: 0.35 });
  for (let i = 0; i < 9; i++) { const x = r.range(-6, 6); k.tube([[x, 6.9, -0.3], [x + 0.2, 8.0, -0.4], [x + r.range(-2.5, 2.5), 8.6, -0.5], [x + r.range(-3, 3), 11, -0.6]], r.range(0.04, 0.09), { c: r.pick(['ink', 'dark', 'ochre']), n: 28 }); }
  k.at(3.2, 0, 3.0, () => { k.figure(personGeometry(), people); }, { ry: 0.35, s: 1.75 });
  k.at(-3.4, 0, 2.5, () => { k.box(1.5, 1.1, 0.9, { c: 'ochre', p: 0.4 }); for (let i = 0; i < 4; i++) k.at(-0.45 + i * 0.3, 1.1, 0, () => k.box(0.2, 0.55, 0.7, { c: r.pick(['pale', 'red', 'sand', 'teal']), b: 0.01 })); }, { ry: 0.25 });
  return { geometry: k.geometry(), cam: (a) => camera([-7.6, 3.4, 13.4], [0.1, 3.75, 0], 41, a), light: [-0.55, 0.7, 0.62], centre: [0, 3, 0], reach: 13, back: [0.16, 0.13, 0.10] };
}

/* An instrument that can look everywhere, and one needle that has to touch one point */
function instrument() {
  const k = new Kit(31), r = k.r;
  k.at(0, 0.1, 0, () => { k.cyl(3.1, 0.35, { c: 'steel', p: 0.8, seg: 48 }); k.at(0, 0.3, 0, () => k.cyl(2.5, 0.3, { c: 'hull', p: 0.8, seg: 48 })); });
  for (let i = 0; i < 48; i++) { const a = i / 48 * 6.283; k.at(Math.cos(a) * 2.8, 0.3, Math.sin(a) * 2.8, () => k.box(0.05, 0.05, i % 4 ? 0.16 : 0.32, { c: 'ink', b: 0 }), { ry: Math.PI / 2 - a }); }
  k.at(0, 0.5, 0, () => { k.both(() => { k.slab([[-0.5, 0], [0.5, 0], [0.32, 1.6], [0.26, 3.6], [-0.26, 3.6], [-0.32, 1.6]], 0.01); k.at(2.55, 0, 0, () => { k.slab([[-0.62, 0], [0.62, 0], [0.36, 1.4], [0.27, 3.5], [-0.27, 3.5], [-0.36, 1.4]], 0.3, { c: 'hull', p: 0.7 }); k.at(0, 3.3, 0, () => k.drum(0.42, 0.55, { c: 'dark', hub: 'red' })); k.at(0.2, 0.7, 0, () => k.greeble(0.4, 1.5, 6, { s: 0.7 }), { ry: Math.PI / 2 }); }); }); });
  k.at(0, 3.8, 0, () => {
    const hoop = (R, w, c, rot, n) => k.at(0, 0, 0, () => { k.ring(R, w, { c, seg: 96 }); k.ring(R - w * 1.9, w * 0.4, { c: 'dark', seg: 96 }); for (let i = 0; i < n; i++) { const a = i / n * 6.283; k.at(Math.cos(a) * R, Math.sin(a) * R, 0, () => k.box(0.12, 0.14, w * 3, { c: i % 6 ? 'steel' : 'red', b: 0.01 }), { rz: a }); } }, rot);
    hoop(2.2, 0.10, 'hull', { rx: 0.35 }, 30); hoop(1.82, 0.085, 'pale', { ry: 1.0, rx: 0.2 }, 24); hoop(1.46, 0.075, 'ochre', { rx: 1.25, ry: 0.3 }, 24);
    k.ball(0.88, { c: 'hull', p: 0.55 }); k.at(0.3, 0.12, 0.72, () => { k.cyl(0.40, 0.3, { c: 'dark', axis: 'z' }); k.at(0, 0, 0.16, () => { k.ring(0.35, 0.05, { c: 'steel' }); k.cyl(0.25, 0.1, { c: 'glass', axis: 'z', g: 0.45 }); }); }, { ry: 0.38, rx: -0.1 });
    for (let i = 0; i < 9; i++) { const a = r.range(0, 6.28), b = r.range(-1.2, 1.2); k.at(Math.cos(a) * Math.cos(b) * 0.88, Math.sin(b) * 0.88, Math.sin(a) * Math.cos(b) * 0.88, () => k.ball(0.09, { c: 'ink', seg: 10, rows: 8 })); }
  });
  // the needle and the field of points
  k.at(0, 5.6, 0, () => { k.drum(0.2, 0.3, { axis: 'y' }); });
  k.at(-3.0, 0.4, 0, () => k.truss(0.5, 6.4, 0.5, { c: 'frame' }));
  k.at(-3.0, 6.8, 0, () => { k.box(0.8, 0.5, 0.8, { c: 'teal', p: 0.3 }); k.bar([1.2, 0.25, 0], [-3.6, 0.25, 0.8], 0.16, { c: 'pale' }); k.bar([1.2, 0.5, 0], [-3.4, 0.36, 0.78], 0.05, { c: 'steel' }); k.at(1.3, -0.1, 0, () => k.box(0.5, 0.7, 0.6, { c: 'dark', b: 0.04 })); });
  k.at(-6.6, 0, 0.8, () => { k.at(0, 7.0, 0, () => k.drum(0.24, 0.3, { axis: 'z', hub: 'red' })); k.bar([0, 7, 0], [0, 3.2, 0], 0.09, { c: 'steel' }); k.at(0, 3.9, 0, () => k.cyl(0.2, 1.1, { c: 'red' })); k.at(0, 2.35, 0, () => k.cyl(0.05, 2.3, { r2: 0.05, c: 'ink' })); k.at(0, 1.18, 0, () => k.cyl(0.012, 0.36, { r2: 0.05, c: 'ink' })); });
  k.at(-6.6, 0, 0.8, () => { k.box(3.8, 0.35, 3.8, { c: 'pale', p: 0.9 }); for (let x = -3; x <= 3; x++) for (let z = -3; z <= 3; z++) { const hot = !x && !z, h = hot ? 0.62 : 0.2 + 0.4 * r(); k.at(x * 0.52, 0.35 + h / 2, z * 0.52, () => k.cyl(0.06, h, { c: hot ? 'red' : 'steel', seg: 10 })); k.at(x * 0.52, 0.35 + h, z * 0.52, () => k.ball(0.1, { c: hot ? 'red' : 'ink', seg: 12, rows: 8 })); } });
  for (let i = 0; i < 7; i++) k.tube([[2.6, 0.7, -0.6 + i * 0.1], [3.4, 0.0 + i * 0.03, 0.4 * i - 1.6], [5, 0.02, i * 0.5 - 1.7], [8.5, 0.02, i * 0.75 - 2.2]], 0.05, { c: i % 3 ? 'ink' : 'red', n: 26 });
  k.at(0, -0.35, 0, () => k.box(24, 0.3, 11, { c: 'pale', p: 2.4, b: 0 }));
  return { geometry: k.geometry(), cam: (a) => camera([-7.2, 5.2, 13.6], [-2.35, 3.25, 0], 42, a), light: [-0.6, 0.75, 0.5], centre: [-2, 3, 0], reach: 12, back: [0.05, 0.10, 0.16], soak: 0.53, focus: [0, 3.8, 0] };
}

/* A maze cut open: someone with a lamp, a hunter made of smoke, and what they both want */
function maze() {
  const k = new Kit(1031), r = rng(90), n = 11, W = 1.25, open = new Set(), seen = new Set(['0,0']), stack = [[0, 0]];
  while (stack.length) { const [x, z] = stack[stack.length - 1], o = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([a, b]) => [x + a, z + b]).filter(([a, b]) => a >= 0 && b >= 0 && a < n && b < n && !seen.has(`${a},${b}`)); if (!o.length) { stack.pop(); continue; } const t = r.pick(o); seen.add(t.join()); open.add(`${x + t[0]},${z + t[1]}`); stack.push(t); }
  const P = (i) => (i - (n - 1) / 2) * W, wall = (x, z, lx, lz) => k.at(x, 0, z, () => { const h = 0.95; k.box(lx + 0.16, h, lz + 0.16, { c: 'pale', p: 0.55, b: 0.015 }); k.at(0, h, 0, () => k.box(lx + 0.24, 0.09, lz + 0.24, { c: 'steel', b: 0.01 })); });
  for (let z = 0; z < n; z++) for (let x = 0; x < n; x++) { if (x < n - 1 && !open.has(`${2 * x + 1},${2 * z}`)) wall(P(x) + W / 2, P(z), 0, W); if (z < n - 1 && !open.has(`${2 * x},${2 * z + 1}`)) wall(P(x), P(z) + W / 2, W, 0); }
  const E = n * W / 2; for (let i = 0; i < n; i++) { wall(P(i), -E, W, 0); wall(-E, P(i), 0, W); }
  // the block it is cut from: floors, pipes and supports underneath
  k.at(0, -0.35, 0, () => k.box(n * W + 0.5, 0.35, n * W + 0.5, { c: 'sand', p: W, b: 0.02 }));
  k.at(0, -2.6, 0, () => k.box(n * W - 1.4, 2.2, n * W - 1.4, { c: 'ink', p: 0.8, b: 0 }));
  for (let i = 0; i < 9; i++) for (const s of [0, 1]) k.at(s ? E - 0.2 : P(i * 1.25), -2.7, s ? P(i * 1.25) : E - 0.2, () => { k.box(0.24, 2.4, 0.24, { c: 'frame', b: 0.02 }); });
  for (let i = 0; i < 4; i++) { k.at(0, -0.75 - i * 0.45, E - 0.35, () => k.cyl(0.11, n * W - 0.8, { c: i % 2 ? 'red' : 'teal', axis: 'x' })); k.at(E - 0.35, -0.75 - i * 0.45, 0, () => k.cyl(0.11, n * W - 0.8, { c: i % 2 ? 'ochre' : 'teal', axis: 'z' })); }
  k.at(0, -3.1, 0, () => k.box(n * W + 0.9, 0.4, n * W + 0.9, { c: 'steel', p: 1.6 }));
  // lamp bearer
  k.at(P(6), 0, P(7), () => { k.figure(personGeometry(), people); k.at(0.42, 0.75, -0.15, () => { k.box(0.2, 0.28, 0.2, { c: 'warm', g: 1, b: 0.02 }); k.at(0, 0.28, 0, () => k.box(0.26, 0.05, 0.26, { c: 'ink', b: 0 })); }); }, { ry: 0.5, s: 1.05 });
  // the hunter: smoke filling a corridor and spilling over the walls
  const puff = (x, y, z, s) => k.at(x, y, z, () => k.ball(s, { c: r() < 0.6 ? [3.1, 2.7, 2.0] : [2.3, 1.9, 1.3], seg: 18, rows: 12 }), { s: [1, 0.8, 1] });
  for (let i = 0; i < 150; i++) { const t = (i / 150) ** 1.15, w = 0.55 * (1 - t * 0.35); puff(P(3) - Math.sin(t * 5.2) * 2.5 - t * 1.4 + r.range(-w, w), 0.75 + (1 - t) ** 2 * 1.5 + Math.sin(t * 9) * 0.25 + r.range(-w, w) * 0.8, P(6) - t * 7.2 + r.range(-w, w), (1 - t * 0.55) * r.range(0.16, 0.46)); }
  for (const s of [-0.17, 0.2]) k.at(P(3) + 0.55 + s, 2.45, P(6) + 0.75 - s * 0.7, () => k.ball(0.12, { c: 'warm', g: 1, seg: 12, rows: 8 }));
  // captives' lanterns and lit pumpkins, scattered through the corridors
  for (const [x, z] of [[1, 9], [9, 8], [8, 2], [4, 9], [9, 5], [2, 6], [6, 1], [10, 10]]) k.at(P(x), 0.27, P(z), () => { for (let i = 0; i < 6; i++) k.at(Math.cos(i * 1.047) * 0.13, 0, Math.sin(i * 1.047) * 0.13, () => k.ball(0.26, { c: 'red', seg: 14, rows: 10 })); k.at(0, 0.24, 0, () => k.cyl(0.04, 0.16, { c: 'leaf', seg: 8 })); });
  for (const [x, z] of [[8, 9], [5, 4], [9, 2]]) k.at(P(x), 0, P(z), () => { k.box(0.7, 0.06, 0.7, { c: 'ink', b: 0 }); for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283; k.bar([Math.cos(a) * 0.3, 0, Math.sin(a) * 0.3], [Math.cos(a) * 0.3, 0.8, Math.sin(a) * 0.3], 0.03, { c: 'ink' }); } k.at(0, 0.8, 0, () => k.cyl(0.35, 0.06, { c: 'ink' })); k.at(0, 0.3, 0, () => k.ball(0.18, { c: 'ochre' })); });
  return { geometry: k.geometry(), cam: (a) => camera([13.5, 14.5, 17.5], [0, -0.9, 0], 38, a), light: [-0.45, 0.8, 0.62], centre: [0, 0, 0], reach: 12, core: [P(6) + 0.3, 1.0, P(7), 4.5], back: [0.20, 0.13, 0.05] };
}

/* A field computer on a school desk, unplugged from the world, with something growing in it */
function seedling() {
  const k = new Kit(67), r = k.r;
  const desk = (x, z, y) => k.at(x, 0, z, () => { k.at(0, 2.5, 0, () => k.box(5.6, 0.2, 3.2, { c: 'sand', p: 1.6, b: 0.04 })); k.both(() => { for (const d of [-1.3, 1.3]) k.bar([2.5, 0, d], [2.4, 2.5, d], 0.15, { c: 'teal' }); k.bar([2.5, 0.4, -1.3], [2.5, 0.4, 1.3], 0.1, { c: 'teal' }); }); k.at(0, 1.9, 0.2, () => k.box(4.4, 0.08, 2.5, { c: 'steel', b: 0.01 })); }, { ry: y });
  k.at(0, -0.3, -2, () => k.box(30, 0.3, 24, { c: 'pale', p: 2.4, b: 0 }));
  desk(0, 0, 0); desk(-8.0, -6.5, 0.06); desk(-0.6, -7.4, -0.05); desk(6.8, -6.8, 0.04);
  for (const [x, z, y] of [[-7.6, -3.8, 0.2], [0.3, -4.9, -0.3], [7.0, -4.2, 0.15]]) k.at(x, 0, z, () => { for (const a of [-0.65, 0.65]) for (const b of [-0.6, 0.6]) k.bar([a, 0, b], [a, 1.5, b], 0.1, { c: 'red' }); k.at(0, 1.5, 0, () => k.box(1.6, 0.13, 1.5, { c: 'ochre', b: 0.03 })); k.both(() => k.bar([0.7, 1.5, 0.65], [0.7, 3.1, 0.8], 0.1, { c: 'red' })); k.at(0, 2.5, 0.76, () => k.box(1.5, 0.6, 0.1, { c: 'ochre', b: 0.03 })); }, { ry: y });
  k.at(-0.3, 2.7, -0.1, () => {
    k.box(3.5, 0.75, 2.1, { c: 'hull', p: 0.8, b: 0.1 });
    k.at(-0.5, 0.75, 0.25, () => { for (let i = 0; i < 4; i++) for (let j = 0; j < 11; j++) k.at(-0.98 + j * 0.2 + i * 0.04, 0, 0.42 - i * 0.2, () => k.box(0.16, 0.07, 0.16, { c: (i * 11 + j) % 17 === 3 ? 'red' : 'pale', b: 0.015 })); });
    k.at(-0.5, 0.72, -0.85, () => { k.box(2.4, 1.95, 0.2, { c: 'hull', p: 0.6, b: 0.06 }); k.at(0, 0.24, 0.11, () => { k.box(2.0, 1.45, 0.04, { c: 'ink', b: 0.01 }); k.at(0, 0.06, 0.03, () => { k.box(1.86, 1.32, 0.02, { c: 'glass', b: 0 }); for (let i = 0; i < 5; i++) k.at(-0.35, 0.18 + i * 0.22, 0.015, () => k.box(0.9 - (i % 3) * 0.2, 0.07, 0.01, { c: 'ink', b: 0 })); k.at(0.52, 0.3, 0.015, () => k.box(0.5, 0.7, 0.01, { c: 'warm', b: 0 })); }); }); }, { rx: -0.2 });
    k.at(0, 0.18, 1.06, () => { for (let i = 0; i < 3; i++) k.at(-1.3 + i * 0.36, 0, 0, () => k.box(0.26, 0.14, 0.05, { c: 'ink', b: 0.01 })); k.at(0.7, 0, 0, () => k.box(1.3, 0.36, 0.05, { c: 'dark', b: 0.02 })); });
    k.at(-1.12, 0.22, 1.42, () => { k.box(0.24, 0.12, 0.66, { c: 'red', b: 0.02 }); });
    k.both((_, s) => k.at(1.76, 0.2, 0, () => { k.box(0.1, 0.24, 1.0, { c: 'steel', b: 0.02 }); }));
    // the bay where the seed was put
    k.at(1.22, 0.72, 0.1, () => {
      k.box(0.86, 0.16, 1.5, { c: 'ink', b: 0.02 }); k.at(0, 0.1, 0, () => { for (let i = 0; i < 24; i++) k.at(r.range(-0.32, 0.32), 0.03, r.range(-0.62, 0.62), () => k.ball(r.range(0.05, 0.11), { c: [1.4, 1.9, 2.5], seg: 8, rows: 6 })); });
      k.tube([[0, 0.1, 0], [0.04, 0.9, 0.05], [-0.10, 1.8, 0.02], [0.06, 2.8, -0.05], [0.02, 3.35, 0.0]], 0.055, { c: 'leaf', n: 30 });
      const leaf = (y, a, L, up) => k.at(0, y, 0, () => { const g = new THREE.PlaneGeometry(1, 1, 8, 12), P = g.attributes.position; for (let i = 0; i < P.count; i++) { const u = P.getY(i) + 0.5, v = P.getX(i) * 2, w = Math.sin(Math.PI * Math.pow(u, 0.72)) * 0.27 * L; P.setXYZ(i, v * w, Math.sin(u * 1.9) * up * L - Math.abs(v) * -0.08 * w * 4, 0.1 + u * L); } g.computeVertexNormals(); k.add(g, { c: 'leaf' }); k.tube([[0, 0, 0.03], [0, Math.sin(0.95) * up * L + 0.01, 0.1 + L * 0.5], [0, Math.sin(1.9) * up * L, 0.1 + L]], 0.014, { c: 'dark', n: 12, seg: 4 }); }, { ry: a });
      [[0.85, 0.6, 0.95, 0.35], [1.15, 3.6, 1.15, 0.4], [1.7, 1.9, 1.25, 0.45], [2.05, 5.0, 1.2, 0.45], [2.55, 0.3, 1.0, 0.6], [2.8, 2.9, 1.0, 0.6], [3.2, 4.4, 0.7, 0.9], [3.3, 1.4, 0.62, 1.0]].forEach((l) => leaf(...l));
    });
    k.at(1.62, 0.75, -0.9, () => { k.drum(0.12, 0.2, { axis: 'z' }); k.bar([0, 0, 0], [0.75, 2.2, -0.1], 0.04, { c: 'ink' }); });
    k.tube([[-1.75, 0.3, -0.5], [-2.4, 0.1, -0.6], [-2.75, -0.1, 0.4], [-2.95, -1.2, 0.8], [-3.1, -1.9, 1.0]], 0.05, { c: 'ink', n: 30 }); k.at(-3.1, -2.2, 1.0, () => k.box(0.2, 0.34, 0.2, { c: 'ochre', b: 0.02 }));
  }, { ry: 0.1 });
  k.at(-2.1, 2.7, 0.95, () => { [['red', 0], ['pale', 0.2], ['teal', 0.36]].forEach(([c, y], i) => k.at(0, y, 0, () => k.box(0.95, 0.17, 0.7, { c, b: 0.01 }), { ry: 0.25 * i - 0.2 })); });
  k.at(1.9, 2.72, 1.15, () => k.cyl(0.03, 0.9, { c: 'ochre', axis: 'x', seg: 6 }), { ry: 0.5 });
  return { geometry: k.geometry(), cam: (a) => camera([-3.6, 6.3, 10.2], [0.1, 3.6, -0.4], 38, a), light: [-0.7, 0.72, 0.42], centre: [0, 2.5, -1], reach: 12, back: [0.05, 0.10, 0.20] };
}

/* The courier that carries the line from one section to the next, seen from above, nose to the right */
function courier() {
  const k = new Kit(83);
  const top = (pts, y, h, o) => k.at(0, y, 0, () => { const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, -z))), { depth: h, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.05, bevelOffset: -0.05, bevelSegments: 1 }); g.rotateX(-Math.PI / 2); k.add(g, o); });
  const sym = (l) => [...l, ...l.slice().reverse().map(([x, z]) => [x, -z])];
  top(sym([[-1.7, 0.42], [-0.4, 0.62], [1.3, 0.44], [2.7, 0.13]]), 0.25, 0.34, { c: 'hull', p: 0.55 });
  top(sym([[-0.4, 0.30], [0.9, 0.30], [1.75, 0.12]]), 0.62, 0.16, { c: 'glass' });
  for (const s of [1, -1]) {
    const m = (l) => l.map(([x, z]) => [x, z * s]);
    top(m([[-1.3, 0.5], [0.35, 0.55], [-0.35, 2.25], [-1.15, 2.4]]), 0.22, 0.14, { c: 'hull', p: 0.6 }); top(m([[-1.17, 2.02], [-0.27, 1.92], [-0.36, 2.25], [-1.15, 2.4]]), 0.27, 0.14, { c: 'red' });
    top(m([[1.25, 0.38], [1.75, 0.34], [1.35, 1.05], [1.02, 1.08]]), 0.30, 0.10, { c: 'red' });
    k.at(-0.72, 0.42, 1.18 * s, () => { k.cyl(0.46, 0.30, { c: 'dark' }); k.at(0, 0.16, 0, () => { k.ring(0.42, 0.07, { axis: 'y', c: 'pale' }); for (let i = 0; i < 6; i++) k.at(0, 0.02, 0, () => k.at(0.2, 0, 0, () => k.box(0.34, 0.04, 0.10, { c: 'steel', b: 0 })), { ry: i * 1.047 }); k.cyl(0.10, 0.14, { c: 'red' }); }); });
    k.at(-1.85, 0.42, 0.27 * s, () => { k.cyl(0.21, 0.7, { c: 'dark', axis: 'x' }); k.at(-0.36, 0, 0, () => k.ring(0.20, 0.05, { axis: 'x', c: 'steel' })); });
  }
  k.at(-0.95, 0.62, 0, () => k.box(0.8, 0.10, 0.26, { c: 'ochre', b: 0.02 }));
  const cam = (a) => { const h = 2.75, c = new THREE.OrthographicCamera(-h * a, h * a, h, -h, 0.1, 40); c.position.set(0.3, 14, 0.001); c.up.set(0, 0, -1); c.lookAt(0.3, 0, 0); c.updateMatrixWorld(); c.updateProjectionMatrix(); return c; };
  return { geometry: k.geometry(), cam, light: [-0.5, 0.75, -0.45], centre: [0, 0, 0], reach: 4, cut: true };
}

export const PLATES = {
  courier: { build: courier, w: 360, h: 360 },
  'tiny-learner': { build: learner, w: 1500, h: 1180 }, continuum: { build: archive, w: 1700, h: 1100 }, 'minimal-intelligence': { build: instrument, w: 1600, h: 1120 },
  labyraze: { build: maze, w: 1500, h: 1240 }, 'aula-semilla': { build: seedling, w: 1500, h: 1240 },
};
