import * as THREE from 'three';
import { LIGHT_GLSL } from './common.js';

const VERT = 'varying vec2 vUv; void main(){ vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }';

const DEPTH_GLSL = /* glsl */ `
uniform sampler2D tDepth;
uniform vec2 uNF;
float linearDepth(vec2 uv) {
  float z = textureLod(tDepth, uv, 0.0).r;
  return uNF.x * uNF.y / (uNF.y - z * (uNF.y - uNF.x));
}`;

/* Light carried by the fog, marched at low resolution and accumulated over frames.
   The camera never moves, so the history is always valid. */
const FOG = LIGHT_GLSL + DEPTH_GLSL + /* glsl */ `
varying vec2 vUv;
uniform sampler2D tPrev;
uniform vec4 uRay;      // tan half width, tan half height, shift x, shift y
uniform float uFrame, uBlend;
uniform int uSteps;

float density(vec3 p) {
  vec2 w = vec2(uTime * 0.045, uTime * 0.018);
  float a = textureLod(uNoise, p.xz * 0.035 + vec2(p.y * 0.030, -p.y * 0.021) + w * 0.12, 0.0).r;
  float b = textureLod(uNoise, p.xz * 0.110 + vec2(-p.y * 0.075, p.y * 0.055) - w * 0.31, 0.0).r;
  float wisps = smoothstep(0.22, 0.86, a * 0.65 + b * 0.35);
  float low = exp(-max(p.y, 0.0) * 0.42);
  return 0.30 + wisps * 0.85 + low * (0.35 + wisps * 1.1);
}
void main() {
  vec2 ndc = vUv * 2.0 - 1.0 + uRay.zw;
  vec3 dir = vec3(ndc * uRay.xy, -1.0);
  float stretch = length(dir);
  float zEnd = min(linearDepth(vUv), 48.0);
  // interleaved gradient noise, shifted every frame
  vec2 fc = gl_FragCoord.xy + 5.588238 * mod(uFrame, 32.0);
  float j = fract(52.9829189 * fract(dot(fc, vec2(0.06711056, 0.00583715))));
  float n = float(uSteps);
  vec3 sum = vec3(0.0);
  float T = 1.0, prev = 1.2;
  vec3 V = dir / stretch;
  float mu = max(dot(V, uMoon), 0.0);
  float phase = 0.32 + 1.5 * pow(mu, 3.0);
  for (int i = 0; i < 64; i++) {
    if (i >= uSteps) break;
    float u = (float(i) + 1.0) / n;
    float z1 = 1.2 + 46.8 * pow(u, 1.55);
    float dz = min(z1, zEnd) - prev;
    if (dz <= 0.0) break;
    vec3 p = cameraPosition + dir * (prev + dz * j);
    float ds = dz * stretch;
    float k = density(p) * 0.034;
    float stepT = exp(-k * ds);
    vec3 L = slitPoint(p) - p;
    float d2 = dot(L, L);
    float warm = uGlow * (0.62 / (0.12 + d2 * 1.25) + 0.050 / (1.0 + d2 * 0.075));
    float moon = canopy(p);
    warm *= 0.35 + 0.65 * smoothstep(SLIT_Y.x - 1.6, SLIT_Y.x + 1.0, p.y) * (1.0 - smoothstep(SLIT_Y.y - 1.0, SLIT_Y.y + 2.2, p.y));
    vec3 light = MOON_COL * moon * phase * 0.62 + SLIT_COL * warm * 1.5 * figureShadow(p);
    light += vec3(0.0125, 0.0250, 0.0240) * (0.35 + 0.65 * smoothstep(-14.0, 8.0, p.x)) * (0.55 + 0.09 * max(p.y, 0.0));
    sum += light * T * (1.0 - stepT);
    T *= stepT;
    prev = min(z1, zEnd);
  }
  vec4 now = vec4(sum, T);
  gl_FragColor = mix(textureLod(tPrev, vUv, 0.0), now, uBlend);
}`;

/* Lay the fog over the scene, choosing the low-res samples that share this pixel's depth */
const RESOLVE = DEPTH_GLSL + /* glsl */ `
varying vec2 vUv;
uniform sampler2D tScene, tFog;
uniform vec2 uFogPx;
void main() {
  float d = linearDepth(vUv);
  vec4 fog = vec4(0.0); float sum = 0.0;
  for (int i = 0; i < 5; i++) {
    vec2 o = i == 0 ? vec2(0.0) : i == 1 ? vec2(0.75, 0.25) : i == 2 ? vec2(-0.25, 0.75) : i == 3 ? vec2(-0.75, -0.25) : vec2(0.25, -0.75);
    vec2 q = vUv + o * uFogPx;
    float w = 1.0 / (0.04 + abs(linearDepth(q) - d) / d);
    fog += textureLod(tFog, q, 0.0) * w; sum += w;
  }
  fog /= sum;
  vec3 c = textureLod(tScene, vUv, 0.0).rgb;
  gl_FragColor = vec4(min(c * fog.a + fog.rgb, vec3(40.0)), 1.0);
}`;

const DOWN = /* glsl */ `
varying vec2 vUv; uniform sampler2D tSrc; uniform vec2 uPx; uniform float uFirst;
vec3 s(vec2 o) { vec3 c = textureLod(tSrc, vUv + o * uPx, 0.0).rgb; return uFirst > 0.5 ? c / (1.0 + max(c.r, max(c.g, c.b)) * 0.12) : c; }
void main() {
  vec3 c = s(vec2(0.0)) * 4.0 + s(vec2(-1.0)) + s(vec2(1.0)) + s(vec2(1.0, -1.0)) + s(vec2(-1.0, 1.0));
  gl_FragColor = vec4(c / 8.0, 1.0);
}`;
const UP = /* glsl */ `
varying vec2 vUv; uniform sampler2D tSrc, tAdd; uniform vec2 uPx; uniform float uMix;
void main() {
  vec3 c = vec3(0.0);
  c += textureLod(tSrc, vUv + vec2(-2.0, 0.0) * uPx, 0.0).rgb + textureLod(tSrc, vUv + vec2(2.0, 0.0) * uPx, 0.0).rgb;
  c += textureLod(tSrc, vUv + vec2(0.0, 2.0) * uPx, 0.0).rgb + textureLod(tSrc, vUv + vec2(0.0, -2.0) * uPx, 0.0).rgb;
  c += (textureLod(tSrc, vUv + vec2(-1.0, 1.0) * uPx, 0.0).rgb + textureLod(tSrc, vUv + uPx, 0.0).rgb + textureLod(tSrc, vUv - uPx, 0.0).rgb + textureLod(tSrc, vUv + vec2(1.0, -1.0) * uPx, 0.0).rgb) * 2.0;
  gl_FragColor = vec4(mix(textureLod(tAdd, vUv, 0.0).rgb, c / 12.0, uMix), 1.0);
}`;

/* The ink pass. The render is treated like a wet drawing: paint gathers into flat
   tones, contours break like a loaded brush, and a wide wash carries the title. */
const INK = DEPTH_GLSL + /* glsl */ `
varying vec2 vUv;
uniform sampler2D tColor, tBloom, uNoise;
uniform vec2 uRes, uFocus;
uniform float uTime, uReveal, uPortrait, uSeed;
uniform int uPaint;

vec3 squash(vec3 c) { return c / (1.0 + dot(c, vec3(0.3, 0.6, 0.1))); }
vec3 unsquash(vec3 c) { return c / max(1.0 - dot(c, vec3(0.3, 0.6, 0.1)), 0.02); }

// four-quadrant Kuwahara: keeps edges, turns foliage noise into dabs
vec3 paint(vec2 uv, float r) {
  vec2 px = 1.0 / uRes;
  vec3 best = vec3(0.0); float low = 1e9;
  for (int k = 0; k < 4; k++) {
    vec2 s = k == 0 ? vec2(1.0) : k == 1 ? vec2(-1.0, 1.0) : k == 2 ? vec2(-1.0) : vec2(1.0, -1.0);
    vec3 m = vec3(0.0); float v = 0.0;
    for (int i = 0; i < 3; i++) for (int j = 0; j < 3; j++) {
      vec3 c = squash(textureLod(tColor, uv + vec2(float(i), float(j)) * s * r * 0.5 * px, 0.0).rgb);
      m += c; v += dot(c, c);
    }
    m /= 9.0; v = v / 9.0 - dot(m, m);
    if (v < low) { low = v; best = m; }
  }
  return unsquash(best);
}
vec3 film(vec3 x) { return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }

void main() {
  float unit = uRes.y / 900.0;
  float aspect = uRes.x / uRes.y;
  vec2 sq = vec2(vUv.x * aspect, vUv.y);
  vec4 fib = textureLod(uNoise, sq * vec2(1.15, 0.42) + 0.17, 0.0);
  vec4 wet = textureLod(uNoise, sq * 0.62 + 0.31, 0.0);
  vec4 fine = textureLod(uNoise, sq * vec2(3.1, 0.9) + 0.6, 0.0);

  vec3 raw = textureLod(tColor, vUv, 0.0).rgb;
  vec3 c = raw;
  if (uPaint > 0) c = mix(raw, paint(vUv, (uPaint > 1 ? 3.4 : 2.6) * max(unit, 0.8)), 0.80);
  c = c * 1.0 + textureLod(tBloom, vUv, 0.0).rgb * vec3(0.30, 0.27, 0.25);

  // contours from depth, with a width that swells and runs dry
  float d = linearDepth(vUv);
  float w = (0.55 + 1.9 * wet.r * wet.r) * unit;
  vec2 px = w / uRes;
  vec4 q = vec4(linearDepth(vUv + vec2(px.x, 0.0)), linearDepth(vUv - vec2(px.x, 0.0)), linearDepth(vUv + vec2(0.0, px.y)), linearDepth(vUv - vec2(0.0, px.y))) / d - 1.0;
  // only the rim of a solid form gets a line: one side falls away, the other holds.
  // Leaves are thinner than the brush and keep their own colour.
  vec2 far = max(q.xz, q.yw), hold = min(q.xz, q.yw);
  vec2 e = smoothstep(0.06, 0.24, far) * (1.0 - smoothstep(0.03, 0.10, hold));
  float edge = max(e.x, e.y * 0.8);
  edge *= smoothstep(0.26, 0.46, fib.g + 0.12) * (1.0 - smoothstep(9.0, 27.0, d));

  c = film(c * 1.34);
  c = mix(c * c * 1.9, c, smoothstep(0.02, 0.42, dot(c, vec3(0.28, 0.60, 0.12))));
  float L = dot(c, vec3(0.28, 0.60, 0.12));

  // tones settle into a few washes; the brush decides where each one ends
  float bristle = ((fib.g - 0.5) * 0.6 + (fine.g - 0.5) * 0.4) * (1.0 - 0.72 * smoothstep(8.0, 30.0, d));
  float v = pow(L, 0.62) * 6.5 + bristle * 1.15 + (wet.r - 0.5) * 0.5;
  float f = fract(v);
  float steps = (floor(v) + smoothstep(0.30, 0.70, f)) / 6.5;
  float toned = pow(max(steps, 0.0), 1.0 / 0.62);
  // the slit's own glow stays a clean gradient, like light on wet paper
  float keep = max(smoothstep(0.62, 0.90, L), smoothstep(0.05, 0.20, c.r - c.b) * smoothstep(7.0, 13.0, d) * 0.85);
  c *= mix(mix(1.0, toned / max(L, 0.004), 0.52), 1.0, keep);

  // cool ink in the shadows, warm paper only where the slit reaches
  L = dot(c, vec3(0.28, 0.60, 0.12));
  float warm = smoothstep(0.02, 0.22, c.r - c.b);
  vec3 ink = vec3(0.0032, 0.0058, 0.0056);
  vec3 grade = mix(vec3(L) * vec3(0.86, 1.02, 0.985), c, 0.62 + 0.38 * warm);
  c = mix(ink, grade, smoothstep(-0.012, 0.075, L + bristle * 0.022));
  c = mix(c, ink * 0.7, edge * 0.88);
  // dry bristle marks left in mid-dark passages
  float dry = smoothstep(0.66, 0.90, fine.g) * smoothstep(0.02, 0.07, L) * (1.0 - smoothstep(0.12, 0.34, L));
  c += vec3(0.60, 0.74, 0.71) * dry * 0.030;

  // the title wash
  float edgeAt = uPortrait > 0.5 ? 1.0 - vUv.y : vUv.x;
  float rag = (wet.r - 0.5) * 0.30 + (textureLod(uNoise, vec2(sq.x * 0.35 + sq.y * 0.9, sq.y * 0.12 - sq.x * 0.05) + 0.4, 0.0).g - 0.5) * 0.14;
  float wash = 1.0 - smoothstep(0.16, 0.68, edgeAt + rag);
  if (uPortrait > 0.5) wash = 1.0 - smoothstep(0.30, 0.66, edgeAt + rag);
  c *= mix(1.0, 0.50, wash * wash * (3.0 - 2.0 * wash));
  float foot = smoothstep(0.17, 0.0, vUv.y + (wet.r - 0.5) * 0.10);
  c *= 1.0 - 0.60 * foot;
  c *= 1.0 - 0.45 * smoothstep(0.80, 1.02, vUv.y);

  // spatter thrown off the edge of the wash
  float cell = textureLod(uNoise, sq * 1.9 + 0.23, 0.0).b;
  float zone = smoothstep(0.05, 0.5, wash) * (1.0 - smoothstep(0.55, 0.95, wash));
  c = mix(c, ink * 0.6, (1.0 - smoothstep(0.10, 0.17, cell)) * zone * 0.85);

  // the drawing soaks in from the light outwards
  if (uReveal < 1.0) {
    float reach = length((vUv - uFocus) * vec2(aspect, 1.0));
    float front = uReveal * (2.3 + aspect * 0.4);
    float soak = smoothstep(front, front - 0.42, reach + (wet.r - 0.5) * 0.75 + bristle * 0.35);
    c = mix(ink * 0.55, c, soak);
  }

  float grain = textureLod(uNoise, gl_FragCoord.xy / 256.0 + vec2(uSeed, uSeed * 1.7), 0.0).a - 0.5;
  c = pow(max(c, 0.0), vec3(1.0 / 2.2));
  c += grain * (0.012 + 0.030 * smoothstep(0.0, 0.25, L));
  gl_FragColor = vec4(c, 1.0);
}`;

export class Post {
  constructor(renderer, shared) {
    this.r = renderer;
    this.shared = shared;
    this.scene = new THREE.Scene();
    this.cam = new THREE.Camera();
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    this.quad = new THREE.Mesh(g);
    this.quad.frustumCulled = false;
    this.scene.add(this.quad);
    const nf = { value: new THREE.Vector2(0.4, 90) }, depth = { value: null };
    const mk = (fragmentShader, uniforms) => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader, uniforms, depthTest: false, depthWrite: false });
    this.fog = mk(FOG, { ...shared, tDepth: depth, uNF: nf, tPrev: { value: null }, uRay: { value: new THREE.Vector4() }, uFrame: { value: 0 }, uBlend: { value: 1 }, uSteps: { value: 16 } });
    this.resolve = mk(RESOLVE, { tDepth: depth, uNF: nf, tScene: { value: null }, tFog: { value: null }, uFogPx: { value: new THREE.Vector2() } });
    this.down = mk(DOWN, { tSrc: { value: null }, uPx: { value: new THREE.Vector2() }, uFirst: { value: 0 } });
    this.up = mk(UP, { tSrc: { value: null }, tAdd: { value: null }, uPx: { value: new THREE.Vector2() }, uMix: { value: 0.6 } });
    this.ink = mk(INK, { tDepth: depth, uNF: nf, uNoise: shared.uNoise, uTime: shared.uTime, tColor: { value: null }, tBloom: { value: null }, uRes: { value: new THREE.Vector2() }, uFocus: { value: new THREE.Vector2(0.8, 0.5) }, uReveal: { value: 0 }, uPortrait: { value: 0 }, uSeed: { value: 0 }, uPaint: { value: 0 } });
    this.materials = [this.fog, this.resolve, this.down, this.up, this.ink];
    this.depth = depth;
    this.frame = 0;
    this.fresh = true;
  }

  size(w, h, q) {
    this.disposeTargets();
    const hdr = { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
    this.rtScene = new THREE.WebGLRenderTarget(w, h, { ...hdr, depthBuffer: true, samples: q.samples });
    this.rtScene.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
    this.rtColor = new THREE.WebGLRenderTarget(w, h, hdr);
    const fw = Math.max(64, Math.round(w * q.fogScale)), fh = Math.max(64, Math.round(h * q.fogScale));
    this.rtFog = [0, 1].map(() => new THREE.WebGLRenderTarget(fw, fh, hdr));
    this.mips = [];
    for (let i = 0, a = w >> 1, b = h >> 1; i < q.bloom && a > 8 && b > 8; i++, a >>= 1, b >>= 1) this.mips.push([new THREE.WebGLRenderTarget(a, b, hdr), new THREE.WebGLRenderTarget(a, b, hdr)]);
    this.depth.value = this.rtScene.depthTexture;
    this.resolve.uniforms.uFogPx.value.set(1 / fw, 1 / fh);
    this.ink.uniforms.uRes.value.set(w, h);
    this.ink.uniforms.uPortrait.value = w / h < 0.85 ? 1 : 0;
    this.ink.uniforms.uPaint.value = q.paint;
    this.fog.uniforms.uSteps.value = q.steps;
    this.fogEvery = q.fogEvery;
    this.fresh = true;
  }

  pass(mat, target) {
    this.quad.material = mat;
    this.r.setRenderTarget(target);
    this.r.render(this.scene, this.cam);
  }

  render(scene, camera, { still = false } = {}) {
    const { r } = this;
    r.setRenderTarget(this.rtScene);
    r.render(scene, camera);

    // the quad camera sits at the origin; the fog needs the real eye position
    this.cam.matrixWorld.copy(camera.matrixWorld);
    this.cam.matrixAutoUpdate = false; this.cam.matrixWorldAutoUpdate = false;

    const runs = still || this.fresh ? (still ? 24 : 6) : (this.frame % this.fogEvery === 0 ? 1 : 0);
    for (let i = 0; i < runs; i++) {
      const u = this.fog.uniforms;
      u.tPrev.value = this.rtFog[0].texture;
      u.uFrame.value = this.frame + i;
      u.uBlend.value = this.fresh ? 1 / (i + 1) : still ? 1 / (i + 1) : 0.10 * Math.min(this.fogEvery, 2);
      this.pass(this.fog, this.rtFog[1]);
      this.rtFog.reverse();
    }
    this.fresh = false;
    this.frame++;

    this.resolve.uniforms.tScene.value = this.rtScene.texture;
    this.resolve.uniforms.tFog.value = this.rtFog[0].texture;
    this.pass(this.resolve, this.rtColor);

    let src = this.rtColor;
    this.mips.forEach(([a], i) => {
      this.down.uniforms.tSrc.value = src.texture;
      this.down.uniforms.uFirst.value = i === 0 ? 1 : 0;
      this.down.uniforms.uPx.value.set(1 / src.width, 1 / src.height);
      this.pass(this.down, a);
      src = a;
    });
    for (let i = this.mips.length - 2; i >= 0; i--) {
      const [a, b] = this.mips[i];
      this.up.uniforms.tSrc.value = src.texture;
      this.up.uniforms.tAdd.value = a.texture;
      this.up.uniforms.uPx.value.set(0.5 / src.width, 0.5 / src.height);
      this.pass(this.up, b);
      src = b;
    }

    const k = this.ink.uniforms;
    k.tColor.value = this.rtColor.texture;
    k.tBloom.value = src.texture;
    k.uSeed.value = still ? 0.37 : (Math.floor(this.frame / 3) * 0.6180339) % 1;
    this.pass(this.ink, null);
  }

  disposeTargets() {
    this.rtScene?.depthTexture?.dispose();
    this.rtScene?.dispose(); this.rtColor?.dispose();
    this.rtFog?.forEach((t) => t.dispose());
    this.mips?.forEach((m) => m.forEach((t) => t.dispose()));
  }
}
