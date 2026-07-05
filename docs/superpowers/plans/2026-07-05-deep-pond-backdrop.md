# Deep Pond Backdrop Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the flat light-blue backdrop with a realistic twilight dark-emerald deep pond — GLSL water shader (depth gradient, caustics, god-rays), flower reflections, contact shadows, and drifting particles — while preserving all existing flower physics and interaction.

**Architecture:** A full-screen PixiJS v8 `Mesh` with a custom GLSL shader renders the living water in one pass, replacing the old gradient sprite + tiling caustics. Reflections/shadows are per-flower sprites in layers between the water and the flowers, updated in the same ticker pass as the flowers, so the existing displacement filters ripple everything together. Pure logic (color conversion, particle motion, reflection transform, particle count) lives in Pixi-free modules unit-tested with Vitest.

**Tech Stack:** PixiJS v8 (Mesh + Geometry + Shader.from `{gl:{vertex,fragment}, resources}`), GLSL (100-style attribute/varying/gl_FragColor), Vite, Vitest.

## Global Constraints

- **Repo:** work in `landingpage/` git repo root, branch created off `main` (currently `c81894c`).
- **Plain JavaScript ES modules only — NO TypeScript.**
- **Pure modules never import `pixi.js`:** `src/util/color.js`, `src/scene/particleSpec.js`, `src/scene/reflectionTransform.js`, `src/responsive/viewport.js` must stay Pixi-free (Vitest runs them in Node).
- **Frame-independent motion:** every per-frame update takes `dtSec`; never assume 60fps.
- **Preserve existing behavior verbatim:** flower drift/spring-home/collisions/soft-core cursor repulsion, ripple displacement filters, reduced-motion gating (`motionOn`), debounced resize→reload, per-layer BlurFilter block.
- **`src/scene/waterLayer.js`, `src/scene/caustics.js`, `src/scene/vignette.js` stay on disk** (documented fallback) but are no longer imported by `main.js`.
- **Conventional Commits; commit after every task; do not push.**

## File Structure

```
src/
  util/color.js               # + hexToRgb01 (pure)
  scene/pondWater.js          # NEW: Mesh + GLSL shader (visual, Pixi)
  scene/particleSpec.js       # NEW: pure particle specs + stepping
  scene/particles.js          # NEW: Pixi render/update of particles
  scene/reflectionTransform.js# NEW: pure mirror-transform math
  scene/reflections.js        # NEW: Pixi reflection sprites
  scene/shadows.js            # NEW: Pixi contact-shadow sprites
  responsive/viewport.js      # + particleCountForViewport (pure)
  config.js                   # + pond / reflection / shadow / particles groups
  main.js                     # re-layered
index.html                    # body background → deep emerald
test/
  color.test.js               # + hexToRgb01 cases
  particleSpec.test.js        # NEW
  reflectionTransform.test.js # NEW
  viewport.test.js            # + particle count cases
```

---

### Task 1: `hexToRgb01` color helper + pond config

**Files:**
- Modify: `src/util/color.js`, `src/config.js`
- Test: `test/color.test.js`

**Interfaces:**
- Produces: `hexToRgb01(hex) -> [r, g, b]` (each 0..1, from `#rrggbb`). `config.pond`, `config.reflection`, `config.shadow`, `config.particles` groups with the exact keys below.

- [ ] **Step 1: Add failing tests to `test/color.test.js`**

Append inside the existing file (new `describe` block; add `hexToRgb01` to the existing import):

```js
import { hexWithAlpha, hexToRgb01 } from '../src/util/color.js';

describe('hexToRgb01', () => {
  it('converts #rrggbb to normalized rgb triple', () => {
    expect(hexToRgb01('#ffffff')).toEqual([1, 1, 1]);
    expect(hexToRgb01('#000000')).toEqual([0, 0, 0]);
    const [r, g, b] = hexToRgb01('#04160f');
    expect(r).toBeCloseTo(4 / 255, 6);
    expect(g).toBeCloseTo(22 / 255, 6);
    expect(b).toBeCloseTo(15 / 255, 6);
  });
});
```

- [ ] **Step 2: Run — expect FAIL** (`npm test -- color`, `hexToRgb01 is not a function`)

- [ ] **Step 3: Implement in `src/util/color.js`**

```js
export function hexToRgb01(hex) {
  const c = hex.replace('#', '');
  return [
    parseInt(c.slice(0, 2), 16) / 255,
    parseInt(c.slice(2, 4), 16) / 255,
    parseInt(c.slice(4, 6), 16) / 255,
  ];
}
```

- [ ] **Step 4: Run — expect PASS** (`npm test -- color`)

- [ ] **Step 5: Add the new config groups to `src/config.js`**

Insert after the `motion:` line, before the closing `};`:

```js
  pond: {
    bgColor: '#04160f',
    deepColor: '#04160f',
    shallowColor: '#0d3a2c',
    causticColor: '#7fe0c3',
    causticIntensity: 0.22,
    causticScale: 3.0,
    causticSpeed: 0.35,
    rayColor: '#bfffe9',
    rayIntensity: 0.16,
    grain: 0.02,
  },
  reflection: { alpha: 0.3, tint: '#9fd8c6', scaleY: 0.55, offsetFactor: 2.4, blur: 2.5 },
  shadow: { alpha: 0.35, scaleFactor: 0.75, offsetY: 10 },
  particles: {
    baseCount: 40,
    minCount: 12,
    sizeMin: 1.5,
    sizeMax: 4,
    speedMin: 2,
    speedMax: 8,
    alphaMin: 0.05,
    alphaMax: 0.22,
    swayAmp: 6,
    swayFreqMin: 0.05,
    swayFreqMax: 0.2,
    color: '#bfe8d8',
  },
```

- [ ] **Step 6: Full test run — expect all previous + new passing** (`npm test`)

- [ ] **Step 7: Commit**

```bash
git add src/util/color.js src/config.js test/color.test.js
git commit -m "feat: hexToRgb01 helper and pond/reflection/shadow/particle config"
```

---

### Task 2: Pond water shader + main.js re-layer

**Files:**
- Create: `src/scene/pondWater.js`
- Modify: `src/main.js`, `index.html`

**Interfaces:**
- Consumes: `hexToRgb01(hex)` from Task 1; `config.pond`.
- Produces: `createPondWater(app, cfg) -> { mesh, step(dtSec) }`. `mesh` is a full-screen Mesh added at the very back of `world`; `step` advances the shader's `uTime`.

- [ ] **Step 1: Write `src/scene/pondWater.js`**

```js
import { Mesh, Geometry, Shader } from 'pixi.js';
import { hexToRgb01 } from '../util/color.js';

const VERT = `
attribute vec2 aPosition;
attribute vec2 aUV;
varying vec2 vUV;
uniform mat3 uProjectionMatrix;
uniform mat3 uWorldTransformMatrix;
uniform mat3 uTransformMatrix;
void main() {
  mat3 mvp = uProjectionMatrix * uWorldTransformMatrix * uTransformMatrix;
  gl_Position = vec4((mvp * vec3(aPosition, 1.0)).xy, 0.0, 1.0);
  vUV = aUV;
}
`;

const FRAG = `
precision mediump float;
varying vec2 vUV;
uniform float uTime;
uniform vec3 uDeepColor;
uniform vec3 uShallowColor;
uniform vec3 uCausticColor;
uniform float uCausticIntensity;
uniform float uCausticScale;
uniform float uCausticSpeed;
uniform vec3 uRayColor;
uniform float uRayIntensity;
uniform float uGrain;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }
float noise(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
             mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}
float fbm(vec2 p) {
  float v = 0.0; float a = 0.5;
  for (int i = 0; i < 4; i++) { v += a * noise(p); p *= 2.03; a *= 0.5; }
  return v;
}

void main() {
  vec2 uv = vUV;

  // Depth: darkest toward the deep center, lighter toward edges/top.
  float radial = distance(uv, vec2(0.5, 0.62));
  float depth = clamp(1.0 - radial * 1.35, 0.0, 1.0);
  vec3 col = mix(uShallowColor, uDeepColor, depth);

  // Caustics: two drifting fbm fields, ridge-combined into filaments,
  // stronger where the water is shallower.
  float t = uTime * uCausticSpeed;
  float n1 = fbm(uv * uCausticScale + vec2(t, -t * 0.7));
  float n2 = fbm(uv * uCausticScale * 1.3 - vec2(t * 0.8, t));
  float caustic = pow(1.0 - abs(n1 - n2), 6.0);
  col += uCausticColor * caustic * uCausticIntensity * (0.35 + 0.65 * (1.0 - depth));

  // God-rays: soft angled interference bands fading away from the top.
  float ray = max(sin((uv.x * 6.0 + uv.y * 2.2) + uTime * 0.15), 0.0)
            * max(sin((uv.x * 11.0 - uv.y * 3.1) - uTime * 0.11), 0.0);
  ray = pow(ray, 3.0) * (1.0 - uv.y) * (1.0 - uv.y);
  col += uRayColor * ray * uRayIntensity;

  // Grain to prevent banding in the dark gradient.
  col += (hash(uv * 1013.0) - 0.5) * uGrain;

  gl_FragColor = vec4(col, 1.0);
}
`;

export function createPondWater(app, cfg) {
  const w = app.screen.width;
  const h = app.screen.height;
  const geometry = new Geometry({
    attributes: {
      aPosition: [0, 0, w, 0, w, h, 0, h],
      aUV: [0, 0, 1, 0, 1, 1, 0, 1],
    },
    indexBuffer: [0, 1, 2, 0, 2, 3],
  });
  const shader = Shader.from({
    gl: { vertex: VERT, fragment: FRAG },
    resources: {
      pondUniforms: {
        uTime: { value: 0, type: 'f32' },
        uDeepColor: { value: hexToRgb01(cfg.pond.deepColor), type: 'vec3<f32>' },
        uShallowColor: { value: hexToRgb01(cfg.pond.shallowColor), type: 'vec3<f32>' },
        uCausticColor: { value: hexToRgb01(cfg.pond.causticColor), type: 'vec3<f32>' },
        uCausticIntensity: { value: cfg.pond.causticIntensity, type: 'f32' },
        uCausticScale: { value: cfg.pond.causticScale, type: 'f32' },
        uCausticSpeed: { value: cfg.pond.causticSpeed, type: 'f32' },
        uRayColor: { value: hexToRgb01(cfg.pond.rayColor), type: 'vec3<f32>' },
        uRayIntensity: { value: cfg.pond.rayIntensity, type: 'f32' },
        uGrain: { value: cfg.pond.grain, type: 'f32' },
      },
    },
  });
  const mesh = new Mesh({ geometry, shader });
  return {
    mesh,
    step(dtSec) {
      shader.resources.pondUniforms.uniforms.uTime += dtSec;
    },
  };
}
```

- [ ] **Step 2: Re-layer `src/main.js`**

Apply exactly these changes, leaving everything else byte-identical:

1. Delete the three imports of `createWaterSprite`, `createCaustics, stepCaustics`, and `createVignette`; add:
```js
import { createPondWater } from './scene/pondWater.js';
```
2. Change `background: config.water.deepColor,` in `app.init` to `background: config.pond.bgColor,`.
3. Replace
```js
world.addChild(createWaterSprite(app, config));

const caustics = createCaustics(app, config);
world.addChild(caustics);
```
with
```js
const pond = createPondWater(app, config);
world.addChild(pond.mesh);
```
4. Delete the line `overlay.addChild(createVignette(app, config));` (keep the `overlay` container itself).
5. In the ticker, replace `stepCaustics(caustics, dtSec, config);` with `pond.step(dtSec);`.

- [ ] **Step 3: Update `index.html` body background**

Change `background: #0a3a5a;` to `background: #04160f;` (prevents a light flash before the canvas loads).

- [ ] **Step 4: Run tests — expect all passing, no regressions** (`npm test`)

- [ ] **Step 5: Build — expect success** (`npm run build`)

- [ ] **Step 6: Visual check (dev server)**

Expected: a dark emerald pond — near-black toward the center, softly lighter at the edges, slow-moving caustic filaments, faint light bands near the top, no banding; flowers float on it and everything still ripples with the cursor.

- [ ] **Step 7: Commit**

```bash
git add src/scene/pondWater.js src/main.js index.html
git commit -m "feat: GLSL deep-pond water shader replaces flat blue backdrop"
```

---

### Task 3: Drifting particles

**Files:**
- Create: `src/scene/particleSpec.js` (pure), `src/scene/particles.js` (Pixi)
- Modify: `src/responsive/viewport.js`, `src/main.js`
- Test: `test/particleSpec.test.js`, `test/viewport.test.js`

**Interfaces:**
- Produces (pure): `createParticleSpecs(count, bounds, rng, cfg) -> Spec[]` where `Spec = { x, y, size, alpha, vy, swayAmp, swayFreq, swayPhase, baseX }`; `stepParticle(spec, dtSec, timeSec, bounds) -> spec` (rises slowly, sways sinusoidally, wraps top→bottom); `particleCountForViewport(w, h, cfg) -> number`.
- Produces (Pixi): `createParticles(app, specs, cfg) -> { container, sprites }` (additive-blended dots); `updateParticles(sprites, specs) -> void`.
- Consumes: `config.particles`, `mulberry32`.

- [ ] **Step 1: Write failing test `test/particleSpec.test.js`**

```js
import { describe, it, expect } from 'vitest';
import { createParticleSpecs, stepParticle } from '../src/scene/particleSpec.js';
import { mulberry32 } from '../src/util/rng.js';
import { config } from '../src/config.js';

const bounds = { width: 1000, height: 800 };

describe('createParticleSpecs', () => {
  it('creates count specs within bounds with size/alpha in range', () => {
    const specs = createParticleSpecs(25, bounds, mulberry32(5), config);
    expect(specs).toHaveLength(25);
    for (const s of specs) {
      expect(s.x).toBeGreaterThanOrEqual(0);
      expect(s.x).toBeLessThanOrEqual(bounds.width);
      expect(s.y).toBeGreaterThanOrEqual(0);
      expect(s.y).toBeLessThanOrEqual(bounds.height);
      expect(s.size).toBeGreaterThanOrEqual(config.particles.sizeMin);
      expect(s.size).toBeLessThanOrEqual(config.particles.sizeMax);
      expect(s.alpha).toBeGreaterThanOrEqual(config.particles.alphaMin);
      expect(s.alpha).toBeLessThanOrEqual(config.particles.alphaMax);
      expect(s.vy).toBeLessThan(0); // particles rise
    }
  });
});

describe('stepParticle', () => {
  const spec = () => ({
    x: 500, baseX: 500, y: 400, size: 2, alpha: 0.1,
    vy: -5, swayAmp: 6, swayFreq: 0.1, swayPhase: 0,
  });

  it('rises by vy * dtSec', () => {
    const p = spec();
    stepParticle(p, 0.5, 0, bounds);
    expect(p.y).toBeCloseTo(397.5, 5);
  });

  it('sways around baseX sinusoidally', () => {
    const p = spec();
    stepParticle(p, 0.016, 2.5, bounds); // sin(2π*0.1*2.5)=sin(π/2)=1
    expect(p.x).toBeCloseTo(506, 4);
  });

  it('wraps from the top back to below the bottom', () => {
    const p = spec();
    p.y = -25;
    stepParticle(p, 0.016, 0, bounds);
    expect(p.y).toBeGreaterThan(bounds.height);
  });
});
```

- [ ] **Step 2: Run — expect FAIL** (`npm test -- particleSpec`)

- [ ] **Step 3: Write `src/scene/particleSpec.js`**

```js
const lerp = (a, b, t) => a + (b - a) * t;

export function createParticleSpecs(count, bounds, rng, cfg) {
  const p = cfg.particles;
  const specs = [];
  for (let i = 0; i < count; i++) {
    const x = rng() * bounds.width;
    specs.push({
      x,
      baseX: x,
      y: rng() * bounds.height,
      size: lerp(p.sizeMin, p.sizeMax, rng()),
      alpha: lerp(p.alphaMin, p.alphaMax, rng()),
      vy: -lerp(p.speedMin, p.speedMax, rng()),
      swayAmp: p.swayAmp * lerp(0.5, 1, rng()),
      swayFreq: lerp(p.swayFreqMin, p.swayFreqMax, rng()),
      swayPhase: rng() * Math.PI * 2,
    });
  }
  return specs;
}

export function stepParticle(spec, dtSec, timeSec, bounds) {
  spec.y += spec.vy * dtSec;
  spec.x = spec.baseX + spec.swayAmp * Math.sin(2 * Math.PI * spec.swayFreq * timeSec + spec.swayPhase);
  if (spec.y < -spec.size * 10) spec.y = bounds.height + spec.size * 10;
  return spec;
}
```

- [ ] **Step 4: Run — expect PASS** (`npm test -- particleSpec`)

- [ ] **Step 5: Add failing viewport test to `test/viewport.test.js`**

Append (add `particleCountForViewport` to the existing import):

```js
describe('particleCountForViewport', () => {
  it('returns ~baseCount at the reference viewport and respects the floor', () => {
    expect(particleCountForViewport(1280, 720, config)).toBe(config.particles.baseCount);
    expect(particleCountForViewport(100, 100, config)).toBe(config.particles.minCount);
  });
});
```

- [ ] **Step 6: Run — expect FAIL** (`npm test -- viewport`)

- [ ] **Step 7: Add to `src/responsive/viewport.js`**

```js
export function particleCountForViewport(w, h, cfg) {
  const ratio = (w * h) / cfg.flowers.referenceArea;
  const count = Math.round(cfg.particles.baseCount * Math.sqrt(ratio));
  return Math.max(cfg.particles.minCount, count);
}
```

- [ ] **Step 8: Run — expect PASS** (`npm test -- viewport`)

- [ ] **Step 9: Write `src/scene/particles.js`**

```js
import { Container, Graphics } from 'pixi.js';

export function createParticles(app, specs, cfg) {
  const container = new Container();
  const sprites = [];
  for (const spec of specs) {
    const g = new Graphics().circle(0, 0, spec.size).fill(cfg.particles.color);
    g.alpha = spec.alpha;
    g.blendMode = 'add';
    container.addChild(g);
    sprites.push(g);
  }
  return { container, sprites };
}

export function updateParticles(sprites, specs) {
  for (let i = 0; i < sprites.length; i++) {
    sprites[i].x = specs[i].x;
    sprites[i].y = specs[i].y;
  }
}
```

- [ ] **Step 10: Wire into `src/main.js`**

Add imports:
```js
import { createParticleSpecs, stepParticle } from './scene/particleSpec.js';
import { createParticles, updateParticles } from './scene/particles.js';
import { flowerCountForViewport, particleCountForViewport, prefersReducedMotion } from './responsive/viewport.js';
```
(the last line replaces the existing viewport import).

After `world.addChild(pond.mesh);` add:
```js
const particleCount = particleCountForViewport(app.screen.width, app.screen.height, config);
const particleSpecs = createParticleSpecs(particleCount, { width: app.screen.width, height: app.screen.height }, mulberry32(11), config);
const particles = createParticles(app, particleSpecs, config);
world.addChild(particles.container);
updateParticles(particles.sprites, particleSpecs);
```

In the ticker, after `pond.step(dtSec);` add:
```js
    for (const p of particleSpecs) stepParticle(p, dtSec, elapsed, { width: app.screen.width, height: app.screen.height });
    updateParticles(particles.sprites, particleSpecs);
```

- [ ] **Step 11: Full test run + build** (`npm test` all pass; `npm run build` succeeds)

- [ ] **Step 12: Commit**

```bash
git add src/scene/particleSpec.js src/scene/particles.js src/responsive/viewport.js src/main.js test/particleSpec.test.js test/viewport.test.js
git commit -m "feat: drifting pond particles with viewport-scaled count"
```

---

### Task 4: Flower reflections

**Files:**
- Create: `src/scene/reflectionTransform.js` (pure), `src/scene/reflections.js` (Pixi)
- Modify: `src/main.js`
- Test: `test/reflectionTransform.test.js`

**Interfaces:**
- Produces (pure): `reflectionTransform(spec, cfg) -> { x, y, rotation, alpha }` where `spec` is a flower spec (`x, y, bobOffset, radius, rotation`).
- Produces (Pixi): `createReflections(app, flowerSprites, flowerSpecs, cfg) -> { container, sprites }` (mirrored, tinted, blurred sprites); `updateReflections(sprites, flowerSprites, flowerSpecs, cfg) -> void`.
- Consumes: flower specs/sprites from the existing flower system; `config.reflection`.

- [ ] **Step 1: Write failing test `test/reflectionTransform.test.js`**

```js
import { describe, it, expect } from 'vitest';
import { reflectionTransform } from '../src/scene/reflectionTransform.js';
import { config } from '../src/config.js';

describe('reflectionTransform', () => {
  const spec = { x: 300, y: 200, bobOffset: 4, radius: 70, rotation: 0.5 };

  it('places the reflection below the flower', () => {
    const t = reflectionTransform(spec, config);
    expect(t.x).toBe(300);
    expect(t.y).toBeCloseTo(200 + 4 + 70 * config.reflection.offsetFactor, 5);
  });

  it('mirrors rotation and uses configured alpha', () => {
    const t = reflectionTransform(spec, config);
    expect(t.rotation).toBeCloseTo(-0.5, 6);
    expect(t.alpha).toBe(config.reflection.alpha);
  });
});
```

- [ ] **Step 2: Run — expect FAIL** (`npm test -- reflectionTransform`)

- [ ] **Step 3: Write `src/scene/reflectionTransform.js`**

```js
export function reflectionTransform(spec, cfg) {
  return {
    x: spec.x,
    y: spec.y + spec.bobOffset + spec.radius * cfg.reflection.offsetFactor,
    rotation: -spec.rotation,
    alpha: cfg.reflection.alpha,
  };
}
```

- [ ] **Step 4: Run — expect PASS** (`npm test -- reflectionTransform`)

- [ ] **Step 5: Write `src/scene/reflections.js`**

```js
import { Container, Sprite, BlurFilter, Rectangle } from 'pixi.js';
import { reflectionTransform } from './reflectionTransform.js';

export function createReflections(app, flowerSprites, flowerSpecs, cfg) {
  const container = new Container();
  container.filters = [new BlurFilter({ strength: cfg.reflection.blur })];
  container.filterArea = new Rectangle(0, 0, app.screen.width, app.screen.height);
  const sprites = [];
  for (let i = 0; i < flowerSprites.length; i++) {
    const src = flowerSprites[i];
    const sp = new Sprite(src.texture);
    sp.anchor.set(0.5);
    sp.tint = cfg.reflection.tint;
    container.addChild(sp);
    sprites.push(sp);
  }
  updateReflections(sprites, flowerSprites, flowerSpecs, cfg);
  return { container, sprites };
}

export function updateReflections(sprites, flowerSprites, flowerSpecs, cfg) {
  for (let i = 0; i < sprites.length; i++) {
    const sp = sprites[i];
    const src = flowerSprites[i];
    const t = reflectionTransform(flowerSpecs[i], cfg);
    sp.x = t.x;
    sp.y = t.y;
    sp.rotation = t.rotation;
    sp.alpha = t.alpha;
    sp.scale.set(src.scale.x, -src.scale.y * cfg.reflection.scaleY);
  }
}
```

- [ ] **Step 6: Wire into `src/main.js`**

Add import:
```js
import { createReflections, updateReflections } from './scene/reflections.js';
```
After the flower field is created and first drawn (`updateFlowerSprites(flowerSprites, flowerSpecs);`) but **before** the `flowerLayers.forEach` blur block, add:
```js
const reflections = createReflections(app, flowerSprites, flowerSpecs, config);
world.addChildAt(reflections.container, world.getChildIndex(flowerLayers[0]));
```
In the ticker, immediately after `updateFlowerSprites(flowerSprites, flowerSpecs);` add:
```js
    updateReflections(reflections.sprites, flowerSprites, flowerSpecs, config);
```

- [ ] **Step 7: Full test run + build** (`npm test`, `npm run build`)

- [ ] **Step 8: Visual check**

Expected: each flower has a soft, dimmed, emerald-tinted mirror image beneath it that moves/ripples with it — flowers now read as floating on the water.

- [ ] **Step 9: Commit**

```bash
git add src/scene/reflectionTransform.js src/scene/reflections.js src/main.js test/reflectionTransform.test.js
git commit -m "feat: rippled flower reflections on the pond surface"
```

---

### Task 5: Contact shadows

**Files:**
- Create: `src/scene/shadows.js`
- Modify: `src/main.js`

**Interfaces:**
- Produces: `createShadows(app, flowerSpecs, cfg) -> { container, sprites }`; `updateShadows(sprites, flowerSpecs, cfg) -> void`. Soft radial-gradient ellipse under each flower at `(x, y + bobOffset + cfg.shadow.offsetY)`, sized `spec.radius * 2 * cfg.shadow.scaleFactor`.
- Consumes: flower specs; `config.shadow`.

- [ ] **Step 1: Write `src/scene/shadows.js`**

```js
import { Container, Sprite, Texture } from 'pixi.js';

function createShadowTexture() {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(0,0,0,1)');
  g.addColorStop(0.6, 'rgba(0,0,0,0.55)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  return Texture.from(c);
}

export function createShadows(app, flowerSpecs, cfg) {
  const container = new Container();
  const texture = createShadowTexture();
  const sprites = [];
  for (const spec of flowerSpecs) {
    const sp = new Sprite(texture);
    sp.anchor.set(0.5);
    sp.alpha = cfg.shadow.alpha;
    container.addChild(sp);
    sprites.push(sp);
  }
  updateShadows(sprites, flowerSpecs, cfg);
  return { container, sprites };
}

export function updateShadows(sprites, flowerSpecs, cfg) {
  for (let i = 0; i < sprites.length; i++) {
    const sp = sprites[i];
    const spec = flowerSpecs[i];
    sp.x = spec.x;
    sp.y = spec.y + spec.bobOffset + cfg.shadow.offsetY;
    const d = spec.radius * 2 * cfg.shadow.scaleFactor;
    sp.width = d;
    sp.height = d * 0.6;
  }
}
```

- [ ] **Step 2: Wire into `src/main.js`**

Add import:
```js
import { createShadows, updateShadows } from './scene/shadows.js';
```
Immediately after the reflections wiring lines, add:
```js
const shadows = createShadows(app, flowerSpecs, config);
world.addChildAt(shadows.container, world.getChildIndex(flowerLayers[0]));
```
In the ticker, after `updateReflections(...)` add:
```js
    updateShadows(shadows.sprites, flowerSpecs, config);
```

- [ ] **Step 3: Full test run + build** (`npm test`, `npm run build`)

- [ ] **Step 4: Visual check**

Expected: a soft dark waterline halo under each flower; combined with the reflection, each flower visibly sits ON the water.

- [ ] **Step 5: Commit**

```bash
git add src/scene/shadows.js src/main.js
git commit -m "feat: soft contact shadows where flowers meet the water"
```

---

### Task 6: Final verification, docs, retire old layers

**Files:**
- Modify: `README.md`
- Verify: no `main.js` imports of `waterLayer.js` / `caustics.js` / `vignette.js`; full suite; build.

- [ ] **Step 1: Confirm retired modules are unimported**

Run: `grep -n "waterLayer\|createCaustics\|createVignette" src/main.js`
Expected: no matches (files stay on disk as the documented fallback).

- [ ] **Step 2: Full test suite** (`npm test`) — all passing.

- [ ] **Step 3: Production build** (`npm run build`) — succeeds; `dist/` untouched by git.

- [ ] **Step 4: Update README description**

In `README.md`, replace the first paragraph's description sentence with:

```markdown
Interactive deep-pond landing backdrop. Flowers float on a dark twilight
pond — GLSL water with depth, caustics and light rays, rippled reflections,
contact shadows and drifting motes — parting smoothly around the cursor.
Built with PixiJS v8 + Vite.
```

- [ ] **Step 5: Commit**

```bash
git add README.md
git commit -m "docs: describe deep-pond backdrop; verify retired layers unimported"
```

---

## Notes for the implementer

- **PixiJS v8 shader idioms:** `Shader.from({ gl: { vertex, fragment }, resources })`; uniforms live under `shader.resources.<group>.uniforms.<name>`; the Mesh vertex shader MUST use the Pixi-provided `uProjectionMatrix`, `uWorldTransformMatrix`, `uTransformMatrix` (mat3) exactly as shown, or the mesh will not render in the right place.
- **GLSL is 100-style** (`attribute`/`varying`/`gl_FragColor`) — matches Pixi v8's documented filter/mesh examples and works on WebGL1+2.
- **Do not reorder the ticker**: pond.step → particles → repulsion/step/soft-core/collisions → updateFlowerSprites → updateReflections → updateShadows → ripples → drawCursorDisplacement.
- **Reduced motion needs no new handling**: the ticker isn't registered when `motionOn` is false, so `uTime` stays 0 and the first render is a calm static frame — same pattern as the rest of the scene.
- **Tuning over rewriting:** all look parameters live in `config.js` (`pond`, `reflection`, `shadow`, `particles`).
