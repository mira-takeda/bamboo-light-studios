import { dress } from './brush.js';
import { setMotion } from './motion.js';

/* Everything here is an enhancement. The page is complete without this file. */
dress();

const canvas = document.getElementById('painting');
const holder = canvas.parentElement;
const picker = document.getElementById('graphics');
const sound = document.getElementById('sound');
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const OPTIONS = ['auto', 'low', 'medium', 'high', 'ultra', 'off'];

const store = {
  get: (k) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } },
};
const asked = new URLSearchParams(location.search).get('graphics') || store.get('bls-graphics');
let choice = OPTIONS.includes(asked) ? asked : 'auto';
if (!asked && navigator.connection?.saveData) choice = 'off';
picker.value = choice;
document.querySelector('.controls').hidden = false;

let scene = null, loading = null;
const auto = picker.querySelector('[value="auto"]');
const label = (tier) => { auto.textContent = choice === 'auto' && tier ? `Auto (${tier})` : 'Auto'; };

function supported() {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
    return !!gl;
  } catch { return false; }
}

async function wake() {
  if (scene || loading) return loading;
  loading = (async () => {
    try {
      const { createScene } = await import('./art/index.js');
      scene = await createScene(canvas, { choice: choice === 'off' ? 'auto' : choice, still: calm.matches, onTier: label });
      canvas.classList.add('ready');
      delete holder.dataset.fallback;
    } catch (e) {
      console.info('Shown as a still image:', e.message);
      holder.dataset.fallback = 'true';
      picker.closest('label').hidden = true;
    }
    loading = null;
  })();
  return loading;
}

if (!supported()) { holder.dataset.fallback = 'true'; picker.closest('label').style.display = 'none'; }
else if (choice !== 'off') {
  // text first: start painting once the page has painted
  requestAnimationFrame(() => setTimeout(wake, 0));
} else holder.dataset.fallback = 'true';

picker.addEventListener('change', async () => {
  choice = picker.value;
  store.set('bls-graphics', choice);
  if (choice === 'off') { scene?.setStill(true); label(null); return; }
  if (!scene) { await wake(); return; }
  scene.setQuality(choice);
  scene.setStill(calm.matches);
});
calm.addEventListener('change', () => scene?.setStill(calm.matches || choice === 'off'));

// the flight and the drawings follow the same two switches: Still, and the system's reduced motion
const move = () => setMotion(!calm.matches && choice !== 'off');
document.fonts.ready.then(move);
picker.addEventListener('change', move); calm.addEventListener('change', move);

let air = null;
sound.addEventListener('click', async () => {
  const on = sound.getAttribute('aria-pressed') !== 'true';
  sound.setAttribute('aria-pressed', String(on));
  sound.querySelector('span').textContent = on ? 'Sound On' : 'Sound Off';
  if (!air) { const { Ambience } = await import('./audio.js'); air = new Ambience(); }
  air.set(sound.getAttribute('aria-pressed') === 'true');
});
document.addEventListener('visibilitychange', () => air?.hush(document.hidden));
