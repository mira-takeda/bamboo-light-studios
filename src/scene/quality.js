/* Four looks of the same forest. The page never depends on any of them: text and
   links are plain HTML. Everyone starts light and Auto climbs only when there is
   room to spare. Ultra is never automatic; a visitor has to ask for it. */
export const TIERS = {
  low:    { density: 0.42, leaves: 0.45, radial: 9,  ground: 0.7, fineLeaves: false, rain: 160,  samples: 2, fogScale: 0.25, fogEvery: 2, steps: 10, bloom: 4, paint: 0, fps: 30, maxDpr: 1.35, maxPixels: 0.62e6 },
  medium: { density: 0.75, leaves: 0.8,  radial: 13, ground: 1.0, fineLeaves: false, rain: 420,  samples: 2, fogScale: 0.33, fogEvery: 1, steps: 16, bloom: 5, paint: 1, fps: 30, maxDpr: 1.5, maxPixels: 1.6e6 },
  high:   { density: 1.25, leaves: 1.35, radial: 20, ground: 1.6, fineLeaves: true,  rain: 900,  samples: 4, fogScale: 0.5,  fogEvery: 1, steps: 28, bloom: 6, paint: 2, fps: 60, maxDpr: 2,   maxPixels: 3.7e6 },
  ultra:  { density: 2.0,  leaves: 2.4,  radial: 32, ground: 2.4, fineLeaves: true,  rain: 1800, samples: 4, fogScale: 0.75, fogEvery: 1, steps: 56, bloom: 7, paint: 2, fps: 60, maxDpr: 2,   maxPixels: 8.3e6 },
};

/* What "Auto" climbs up and down (all but the last rung) */
export const LADDER = [
  { tier: 'low', scale: 0.55 },
  { tier: 'low', scale: 0.7 },
  { tier: 'low', scale: 1 },
  { tier: 'medium', scale: 0.7 },
  { tier: 'medium', scale: 1 },
  { tier: 'high', scale: 0.75 },
  { tier: 'high', scale: 1 },
  { tier: 'ultra', scale: 1 },
];

export function guessRung(gl) {
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  const name = String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER)).toLowerCase();
  const phone = matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 900;
  if (/swiftshader|llvmpipe|software|basic render/.test(name)) return 0;
  if (/rtx|radeon rx [5-9]\d{3}|apple m\d|arc\(?t?m?\)? [ab]\d/.test(name)) return 5;
  if (/gtx|radeon rx|radeon pro|quadro|nvidia/.test(name)) return 4;
  if (/intel/.test(name)) return /iris|xe|arc/.test(name) ? 3 : 1;
  if (phone) return /apple|adreno.*(7[3-9]\d|8\d\d)|immortalis/.test(name) ? 3 : 1;
  return 1;
}

/* Watches real frame times. Steps down quickly, climbs only after a long steady
   stretch, and never retries a level that already proved too heavy. */
export class Governor {
  constructor(move) { this.move = move; this.reset(); }
  reset() { this.level = 0; this.ceiling = Infinity; this.good = 0; this.rest(); }
  rest() { this.skip = 24; this.times = []; }
  sample(ms, target) {
    if (this.skip > 0) { this.skip--; return; }
    if (ms > 400) return; // tab switch or a one-off stall
    this.times.push(ms);
    if (this.times.length < 48) return;
    const t = this.times.sort((a, b) => a - b);
    const mid = t[24], slow = t[40];
    this.times = [];
    if (mid > target * 1.35 || slow > target * 1.9) {
      this.good = 0;
      this.ceiling = this.level - 1;
      if (this.move(-1)) this.level--;
      this.rest();
    } else if (mid < target * 1.12 && slow < target * 1.3) {
      if (++this.good >= 4 && this.level < this.ceiling) {
        this.good = 0;
        if (this.move(1)) this.level++;
        this.rest();
      }
    } else this.good = 0;
  }
}
