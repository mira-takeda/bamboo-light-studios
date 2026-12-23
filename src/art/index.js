import * as THREE from 'three';
import { Painter } from './paint.js';
import { dockScene } from './machine.js';

/* The picture is the same for everyone; levels only change how many pixels it is painted with. */
export const LEVELS = {
  low:    { maxDpr: 1,   maxPixels: 1.0e6, samples: 8,  fps: 24 },
  medium: { maxDpr: 1.5, maxPixels: 2.2e6, samples: 12, fps: 30 },
  high:   { maxDpr: 2,   maxPixels: 4.2e6, samples: 20, fps: 60 },
  ultra:  { maxDpr: 3,   maxPixels: 9.0e6, samples: 36, fps: 60 },
};
const ORDER = ['low', 'medium', 'high'];

function guess(gl) {
  const e = gl.getExtension('WEBGL_debug_renderer_info'), n = String(gl.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : gl.RENDERER)).toLowerCase();
  if (/swiftshader|llvmpipe|software|basic render/.test(n)) return 'low';
  return /rtx|gtx|radeon rx|apple m\d/.test(n) ? 'high' : 'medium';
}

export function heroCamera(aspect) {
  const portrait = THREE.MathUtils.clamp((1.2 - aspect) / 0.55, 0, 1), mix = THREE.MathUtils.lerp;
  const cam = new THREE.PerspectiveCamera(mix(47, 66, portrait), aspect, 0.5, 320);
  cam.position.set(-1.6, 1.75, mix(24, 36, portrait)); cam.updateMatrixWorld(); cam.updateProjectionMatrix();
  // lens shift keeps the machine upright while it towers over the reader
  cam.projectionMatrix.elements[8] = -mix(aspect > 1.45 ? 0.46 : 0.44, 0.10, portrait); cam.projectionMatrix.elements[9] = mix(0.72, 0.745, portrait);
  cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
  return cam;
}
export const heroSubject = (geometry, aspect) => ({ geometry, camera: heroCamera(aspect), light: [-0.62, 0.72, 0.52], centre: [0, 10, 0], reach: 26, core: [0, 13.6, 1.3, 1.7] });

export async function createScene(canvas, { choice = 'auto', still = false, onTier = () => {} } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, depth: false, powerPreference: 'default' });
  if (!renderer.extensions.get('EXT_color_buffer_float') && !renderer.extensions.get('EXT_color_buffer_half_float')) throw new Error('No float render targets');
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace; renderer.setPixelRatio(1);
  const art = new Painter(renderer), geometry = dockScene(), show = art.show.uniforms, tilt = new THREE.Vector2();
  let level = choice === 'auto' ? guess(renderer.getContext()) : choice, setting = choice, cssW = 0, cssH = 0;
  let visible = !document.hidden, onScreen = true, lost = false, running = false, raf = 0, last = 0, clock = 0, shown = still ? 1 : 0, gone = 0, slow = [];

  function layout() {
    const q = LEVELS[level]; cssW = canvas.clientWidth || innerWidth; cssH = canvas.clientHeight || innerHeight;
    const s = Math.min(Math.min(devicePixelRatio || 1, q.maxDpr), Math.sqrt(q.maxPixels / (cssW * cssH))), w = Math.round(cssW * s), h = Math.round(cssH * s);
    renderer.setSize(w, h, false);
    const subject = heroSubject(geometry, cssW / cssH); art.begin(subject, w, h, q.samples);
    const f = new THREE.Vector3(...subject.core).project(subject.camera); show.uFocus.value.set(f.x * 0.5 + 0.5, f.y * 0.5 + 0.5);
    Object.assign(canvas.dataset, { tier: level, pixels: `${w}x${h}` }); onTier(level);
  }
  const paintAll = () => { while (!art.step()); };
  function draw() {
    show.uTime.value = clock; show.uReveal.value = shown;
    // on the way out the colour withdraws towards the light and leaves the drawing
    gone += ((still ? 0 : Math.min(1, Math.max(0, scrollY / cssH * 1.35 - 0.12))) - gone) * 0.22; show.uSoak.value = 1 - gone * 0.62; show.uLive.value = still ? 0 : 1;
    art.present(); canvas.dataset.frames = String(+(canvas.dataset.frames || 0) + 1);
  }
  function tick(now) {
    raf = requestAnimationFrame(tick);
    const gap = 1000 / LEVELS[level].fps, real = now - last; if (real < gap - 3) return;
    last = now; const dt = Math.min(real, 80) / 1000; clock += dt;
    if (shown < 1) shown = Math.min(1, shown + dt / 4.2);
    show.uTilt.value.lerp(tilt, 0.06); draw();
    if (setting === 'auto' && shown >= 1 && real < 400) { // step down if this device struggles
      slow.push(real); if (slow.length === 60) { slow.sort((a, b) => a - b); if (slow[30] > gap * 1.45 && ORDER.indexOf(level) > 0) { level = ORDER[ORDER.indexOf(level) - 1]; layout(); paintAll(); } slow = []; }
    }
  }
  function update() {
    const go = visible && onScreen && !lost && !still;
    if (go && !running) { running = true; last = performance.now(); slow = []; raf = requestAnimationFrame(tick); }
    if (!go && running) { running = false; cancelAnimationFrame(raf); }
    canvas.dataset.running = String(running);
  }
  const rest = () => new Promise((f) => setTimeout(f, 0));

  layout();
  await Promise.all([renderer.compileAsync(art.scene, art.camera), ...[art.gather, art.wash, art.show].map((m) => { const s = new THREE.Scene(); s.add(new THREE.Mesh(art.quad.geometry, m)); return renderer.compileAsync(s, art.camera); })]);
  while (!art.step()) await rest(); // painted off to the side, without holding up the page
  draw();

  let timer = 0;
  new ResizeObserver(() => { clearTimeout(timer); timer = setTimeout(() => { if (Math.abs(canvas.clientWidth - cssW) < 2 && Math.abs(canvas.clientHeight - cssH) < 90) return; layout(); paintAll(); draw(); }, 160); }).observe(canvas);
  new IntersectionObserver(([e]) => { onScreen = e.isIntersecting; update(); }).observe(canvas);
  document.addEventListener('visibilitychange', () => { visible = !document.hidden; update(); });
  if (matchMedia('(hover: hover)').matches) addEventListener('pointermove', (e) => tilt.set((e.clientX / innerWidth - 0.5) * -0.011, (e.clientY / innerHeight - 0.5) * 0.007), { passive: true });
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); lost = true; canvas.classList.remove('ready'); update(); });
  canvas.addEventListener('webglcontextrestored', () => { lost = false; layout(); paintAll(); draw(); canvas.classList.add('ready'); update(); });
  update();
  return {
    setQuality(v) { setting = v; level = v === 'auto' ? guess(renderer.getContext()) : v; layout(); paintAll(); draw(); },
    setStill(v) { still = v; if (v) { shown = 1; tilt.set(0, 0); show.uTilt.value.set(0, 0); draw(); } update(); },
  };
}
