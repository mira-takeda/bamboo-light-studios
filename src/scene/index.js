import * as THREE from 'three';
import { EYE, MOON, SLIT, makeNoise } from './common.js';
import { buildForest } from './forest.js';
import { buildFigure, buildSlit } from './figure.js';
import { Post } from './post.js';
import { TIERS, LADDER, guessRung, Governor } from './quality.js';

const TAN = Math.tan((40 * Math.PI) / 360);

export async function createScene(canvas, { choice = 'auto', still = false, onTier = () => {} } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance' });
  if (!renderer.extensions.get('EXT_color_buffer_float') && !renderer.extensions.get('EXT_color_buffer_half_float')) throw new Error('No HDR render targets');
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace; // the ink pass writes display values itself
  renderer.autoClear = true;
  renderer.setClearColor(0x040807, 1);

  const uniforms = {
    uTime: { value: 0 }, uGlow: { value: 1 },
    uMoon: { value: MOON }, uNoise: { value: makeNoise() },
  };
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(40, 1, 0.4, 90);
  camera.position.set(0, EYE, 0);
  camera.updateMatrixWorld();
  const post = new Post(renderer, uniforms);

  let forest, figure, slit, built = '', q, rung, pixelScale = 1;
  let cssW = 1, cssH = 1;
  let running = false, visible = true, onScreen = true, raf = 0, lost = false;
  let start = 0, last = 0, clock = 0, reveal = still ? 1 : 0;

  const governor = new Governor((step) => {
    if (setting !== 'auto') return false;
    const next = rung + step;
    if (next < 0 || LADDER[next].tier === 'ultra') return false;
    apply(next);
    return true;
  });
  let setting = choice;

  function plant(tier) {
    if (built === tier) return;
    for (const o of [forest, figure, slit]) if (o) { scene.remove(o); o.userData.dispose ? o.userData.dispose() : (o.geometry.dispose(), o.material.dispose()); }
    forest = buildForest(uniforms, TIERS[tier]);
    figure = buildFigure(uniforms, TIERS[tier]);
    slit = buildSlit(uniforms);
    scene.add(forest, figure, slit);
    built = tier;
  }

  function apply(n) {
    rung = n;
    const { tier, scale } = LADDER[n];
    q = TIERS[tier];
    pixelScale = scale;
    plant(tier);
    layout();
    canvas.dataset.tier = tier;
    canvas.dataset.scale = scale;
    onTier(tier);
  }

  function layout() {
    cssW = canvas.clientWidth || window.innerWidth;
    cssH = canvas.clientHeight || window.innerHeight;
    const aspect = cssW / cssH;
    const dpr = Math.min(window.devicePixelRatio || 1, q.maxDpr);
    // keep internal pixels within what the tier was budgeted for
    let s = dpr * pixelScale;
    s = Math.min(s, Math.sqrt(q.maxPixels / (cssW * cssH)));
    const w = Math.max(160, Math.round(cssW * s)), h = Math.max(160, Math.round(cssH * s));
    renderer.setPixelRatio(1);
    renderer.setSize(w, h, false);

    // Lens shift instead of turning the camera: culms stay upright and the path
    // can be placed freely beside (desktop) or below (phone) the title.
    const portrait = THREE.MathUtils.clamp((1.25 - aspect) / 0.6, 0, 1);
    const mix = THREE.MathUtils.lerp;
    const zoom = mix(1, 1.4, portrait);
    const sx = mix(aspect > 1.45 ? 0.66 : 0.56, 0.42, portrait), sy = mix(-0.27, -0.60, portrait);
    const tx = TAN * zoom * aspect, ty = TAN * zoom;
    camera.aspect = aspect;
    camera.fov = 2 * Math.atan(ty) * 180 / Math.PI;
    camera.updateProjectionMatrix();
    camera.projectionMatrix.elements[8] = -sx;
    camera.projectionMatrix.elements[9] = -sy;
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    post.fog.uniforms.uRay.value.set(tx, ty, -sx, -sy);
    const f = new THREE.Vector3(SLIT.x, 3.4, SLIT.z).project(camera);
    post.ink.uniforms.uFocus.value.set(f.x * 0.5 + 0.5, f.y * 0.5 + 0.5);
    post.size(w, h, q);
    canvas.dataset.pixels = `${w}x${h}`;
  }

  function draw() {
    uniforms.uTime.value = 40 + clock;
    const breath = Math.sin(clock * 0.42) * 0.045 + Math.sin(clock * 0.97) * 0.02;
    uniforms.uGlow.value = still ? 1 : 1 + breath;
    post.ink.uniforms.uReveal.value = reveal;
    post.render(scene, camera, { still });
    canvas.dataset.frames = String(+(canvas.dataset.frames || 0) + 1);
  }

  function tick(now) {
    raf = requestAnimationFrame(tick);
    const gap = 1000 / q.fps;
    if (now - last < gap - 3) return;
    const dt = last ? Math.min(now - last, 100) : 16;
    const real = now - last;
    last = now;
    clock += dt / 1000;
    if (reveal < 1) {
      const t = Math.min(1, (now - start) / 3000);
      reveal = 1 - Math.pow(1 - t, 2.2);
      if (t >= 1) reveal = 1;
    }
    draw();
    governor.sample(real, gap);
  }

  function update() {
    const should = visible && onScreen && !lost && !still;
    if (should && !running) { running = true; last = 0; governor.rest(); raf = requestAnimationFrame(tick); }
    if (!should && running) { running = false; cancelAnimationFrame(raf); }
    canvas.dataset.running = String(running);
  }

  apply(choice === 'auto' ? guessRung(renderer.getContext()) : LADDER.findLastIndex((l) => l.tier === choice));

  // compile everything without freezing the page, then show the first frame
  const programs = new THREE.Scene();
  for (const m of post.materials) { const k = new THREE.Mesh(post.quad.geometry, m); k.frustumCulled = false; programs.add(k); }
  await Promise.all([renderer.compileAsync(scene, camera), renderer.compileAsync(programs, camera)]);
  draw();
  if (still) draw();
  start = performance.now();

  let timer = 0;
  const resize = () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      // phone address bars change the height slightly; ignore that
      if (Math.abs(canvas.clientWidth - cssW) < 2 && Math.abs(canvas.clientHeight - cssH) < 2) return;
      layout(); draw(); governor.rest();
    }, 120);
  };
  new ResizeObserver(resize).observe(canvas);
  document.addEventListener('visibilitychange', () => { visible = !document.hidden; update(); });
  new IntersectionObserver(([e]) => { onScreen = e.isIntersecting; update(); }).observe(canvas);
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); lost = true; update(); canvas.classList.remove('ready'); });
  canvas.addEventListener('webglcontextrestored', () => { lost = false; built = ''; apply(rung); draw(); canvas.classList.add('ready'); update(); });
  visible = !document.hidden;
  update();

  return {
    get tier() { return LADDER[rung].tier; },
    counts: () => forest.userData.counts,
    setQuality(v) {
      setting = v;
      governor.reset();
      apply(v === 'auto' ? guessRung(renderer.getContext()) : LADDER.findLastIndex((l) => l.tier === v));
      draw();
    },
    setStill(v) { still = v; if (v) { reveal = 1; draw(); } update(); },
  };
}
