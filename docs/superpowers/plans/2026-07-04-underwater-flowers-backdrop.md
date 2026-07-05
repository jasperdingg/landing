# Underwater Flowers Backdrop — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a single-screen, GPU-accelerated web backdrop where the visitor feels submerged looking up at a sunlit water surface blanketed in drifting, photoreal flowers; the cursor parts nearby flowers and sends ripples across the surface.

**Architecture:** A PixiJS v8 app renders a `world` container (water gradient → caustics shimmer → depth-layered flower sprites) with two stacked `DisplacementFilter`s (ambient wobble + cursor ripples), plus a non-displaced `overlay` container for the vignette. Pure logic (flower specs/motion, ripple state, repulsion, viewport sizing, manifest, color) lives in dependency-free modules that are unit-tested with Vitest; PixiJS-touching modules are verified visually in the dev server.

**Tech Stack:** PixiJS v8, Vite, Vitest, vanilla ES modules, Canvas 2D for procedurally-generated textures (water gradient, noise, displacement map, vignette). Deployed as static files to GitHub Pages.

## Global Constraints

- **Repo:** work inside the existing `landingpage/` git repo (remote `jasperdingg/landing`). Repo root is the project root.
- **No TypeScript** — plain `.js` ES modules only.
- **GitHub Pages base path:** the site serves from `https://jasperdingg.github.io/landing/`, so Vite `base` MUST be `'/landing/'` and all runtime asset URLs MUST be prefixed with `import.meta.env.BASE_URL`.
- **Pure modules never import `pixi.js`.** Files under `src/util/`, `src/scene/gradient.js`, `src/scene/flowerSpec.js`, `src/input/ripples.js`, `src/input/repulsion.js`, `src/responsive/viewport.js`, and `scripts/manifest.js` must stay Pixi-free so Vitest runs them in Node with no WebGL/canvas. All tunables are passed in as a `cfg` argument (imported from `src/config.js`, which is plain data).
- **User assets:** the user drops transparent flower PNGs into `public/flowers/`. Code must run with an empty folder (procedural placeholder flowers) and swap to the real PNGs with no code change.
- **Name/typography is OUT OF SCOPE** — do not add "Jasper Ding" text or the links in this plan.
- **Frame-independent motion:** every per-frame update takes `dtSec` (seconds since last frame). Never assume 60fps.
- **Commit after every task** using Conventional Commits. Do not push; the user pushes when ready.

## File Structure

```
landingpage/                    # repo root (= project root)
  index.html
  vite.config.js
  package.json
  .gitignore
  public/
    flowers/
      .gitkeep                  # keeps empty dir; user drops PNGs here; flowers.json generated here
  scripts/
    manifest.js                 # buildManifest(fileNames) — pure
    gen-manifest.js             # scans public/flowers → public/flowers/flowers.json (Node)
  src/
    main.js                     # bootstrap + ticker wiring (grows each task)
    config.js                   # all tunables (plain data)
    util/
      color.js                  # hexWithAlpha (pure)
      rng.js                    # mulberry32 seeded rng (pure)
    scene/
      gradient.js               # waterGradientStops (pure)
      noise.js                  # createCloudNoiseTexture (Pixi/canvas)
      waterLayer.js             # createWaterSprite (Pixi/canvas)
      caustics.js               # createCaustics + stepCaustics (Pixi)
      vignette.js               # createVignette (Pixi/canvas)
      ambientDisplacement.js    # createAmbientDisplacement + step (Pixi)
      flowerSpec.js             # createFlowerSpecs, stepFlowerSpec (pure)
      flowers.js                # loadFlowerTextures, renderFlowerField, updateFlowerSprites (Pixi)
    input/
      ripples.js                # spawnRipple, stepRipples, rippleRadius, rippleAlpha (pure)
      repulsion.js              # repulsionForce (pure)
      pointer.js                # attachPointer (DOM)
      cursorDisplacement.js     # createCursorDisplacement + drawCursorDisplacement (Pixi/canvas)
    responsive/
      viewport.js               # flowerCountForViewport, prefersReducedMotion (pure)
  test/
    *.test.js
  docs/superpowers/...          # spec + this plan
```

---

### Task 1: Project scaffold — full-screen sunny-blue canvas

**Files:**
- Create: `package.json`, `vite.config.js`, `index.html`, `.gitignore`, `src/main.js`, `src/config.js`, `public/flowers/.gitkeep`, `test/config.test.js`

**Interfaces:**
- Produces: `config` (default export object) from `src/config.js` with the full tunables tree used by all later tasks.

- [ ] **Step 1: Initialize npm and install deps**

Run in repo root:
```bash
npm init -y
npm install pixi.js
npm install -D vite vitest
```

- [ ] **Step 2: Write `package.json` scripts**

Replace the `"scripts"` block in `package.json` with (keep the version fields npm wrote for `pixi.js`/`vite`/`vitest`):
```json
{
  "type": "module",
  "scripts": {
    "gen": "node scripts/gen-manifest.js",
    "dev": "vite",
    "build": "vite build",
    "preview": "vite preview",
    "test": "vitest run",
    "test:watch": "vitest"
  }
}
```
(`gen` is added to `dev`/`build` in Task 6 once the script exists.)

- [ ] **Step 3: Write `.gitignore`**

```
node_modules/
dist/
public/flowers/flowers.json
.DS_Store
```

- [ ] **Step 4: Write `vite.config.js`**

```js
import { defineConfig } from 'vite';

export default defineConfig({
  base: '/landing/',
  test: {
    environment: 'node',
    include: ['test/**/*.test.js'],
  },
});
```

- [ ] **Step 5: Write `index.html`**

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Jasper Ding</title>
    <style>
      html, body { margin: 0; height: 100%; overflow: hidden; background: #0a3a5a; }
      #app, canvas { display: block; width: 100%; height: 100%; }
      canvas { touch-action: none; }
    </style>
  </head>
  <body>
    <div id="app"></div>
    <script type="module" src="/src/main.js"></script>
  </body>
</html>
```

- [ ] **Step 6: Write `src/config.js` (full tunables tree)**

```js
export const config = {
  water: {
    topColor: '#bfe6ff',
    midColor: '#4aa8e0',
    deepColor: '#1f6fb2',
    sun: { x: 0.5, y: 0.26, radius: 0.55, color: '#ffffff', intensity: 0.9 },
  },
  caustics: { alpha: 0.18, scale: 1.6, speedX: 0.02, speedY: 0.015, blend: 'add' },
  flowers: {
    baseCount: 46,
    minCount: 14,
    referenceArea: 1280 * 720,
    depthLayers: 3,
    scaleByDepth: [0.55, 0.85, 1.25],
    alphaByDepth: [0.8, 0.92, 1.0],
    blurByDepth: [1.6, 0.6, 0],
    tintByDepth: ['#bfe0ef', '#e6f4ff', '#ffffff'],
    drift: { speedMin: 3, speedMax: 9 },
    bob: { ampMin: 3, ampMax: 8, freqMin: 0.15, freqMax: 0.4 },
    spin: { min: -0.06, max: 0.06 },
    sizePx: 150,
  },
  ripples: {
    ambientScale: 14,
    ambientSpeed: { x: 8, y: 5 },
    cursorScale: 42,
    ring: { life: 1.4, speed: 260, thickness: 40, strength: 0.9 },
    spawnIntervalMs: 45,
    maxRipples: 60,
  },
  repulsion: { radius: 150, strength: 900, springBack: 3.5 },
  vignette: { alpha: 0.55, innerRadius: 0.42, outerRadius: 0.95 },
  motion: { forceReducedMotion: false },
};

export default config;
```

- [ ] **Step 7: Write `src/main.js` (minimal bootstrap)**

```js
import { Application } from 'pixi.js';
import { config } from './config.js';

const app = new Application();
await app.init({
  background: config.water.midColor,
  resizeTo: window,
  antialias: true,
  resolution: Math.min(window.devicePixelRatio || 1, 2),
  autoDensity: true,
});
document.getElementById('app').appendChild(app.canvas);
```

- [ ] **Step 8: Write `public/flowers/.gitkeep`** (empty file)

- [ ] **Step 9: Write the harness-proving test `test/config.test.js`**

```js
import { describe, it, expect } from 'vitest';
import { config } from '../src/config.js';

describe('config', () => {
  it('exposes the required tunable groups', () => {
    for (const key of ['water', 'caustics', 'flowers', 'ripples', 'repulsion', 'vignette', 'motion']) {
      expect(config[key]).toBeTypeOf('object');
    }
  });

  it('has three depth layers with matching per-depth arrays', () => {
    const f = config.flowers;
    expect(f.depthLayers).toBe(3);
    for (const arr of [f.scaleByDepth, f.alphaByDepth, f.blurByDepth, f.tintByDepth]) {
      expect(arr).toHaveLength(f.depthLayers);
    }
  });
});
```

- [ ] **Step 10: Run tests — expect PASS**

Run: `npm test`
Expected: 2 passing tests (proves Vitest works).

- [ ] **Step 11: Run the dev server and verify visually**

Run: `npm run dev`
Expected: browser at the printed localhost URL shows a full-screen solid sunny-blue canvas that fills the window and resizes with it. No console errors.

- [ ] **Step 12: Commit**

```bash
git add -A
git commit -m "chore: scaffold Vite + PixiJS + Vitest with full-screen canvas"
```

---

### Task 2: Water base gradient + sun glow

**Files:**
- Create: `src/util/color.js`, `src/scene/gradient.js`, `src/scene/waterLayer.js`, `test/color.test.js`, `test/gradient.test.js`
- Modify: `src/main.js`

**Interfaces:**
- Produces: `hexWithAlpha(hex, alpha) -> "rgba(r, g, b, a)"`; `waterGradientStops(water) -> [{offset, color}]`; `createWaterSprite(app, cfg) -> Sprite` (full-screen).
- Consumes: `config.water`.

- [ ] **Step 1: Write failing test `test/color.test.js`**

```js
import { describe, it, expect } from 'vitest';
import { hexWithAlpha } from '../src/util/color.js';

describe('hexWithAlpha', () => {
  it('converts #rrggbb + alpha to an rgba() string', () => {
    expect(hexWithAlpha('#ffffff', 0.5)).toBe('rgba(255, 255, 255, 0.5)');
    expect(hexWithAlpha('#000000', 0)).toBe('rgba(0, 0, 0, 0)');
    expect(hexWithAlpha('#4aa8e0', 1)).toBe('rgba(74, 168, 224, 1)');
  });
});
```

- [ ] **Step 2: Run — expect FAIL** (`Cannot find module '../src/util/color.js'`)

Run: `npm test -- color`

- [ ] **Step 3: Write `src/util/color.js`**

```js
export function hexWithAlpha(hex, alpha) {
  const c = hex.replace('#', '');
  const r = parseInt(c.slice(0, 2), 16);
  const g = parseInt(c.slice(2, 4), 16);
  const b = parseInt(c.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}
```

- [ ] **Step 4: Run — expect PASS** (`npm test -- color`)

- [ ] **Step 5: Write failing test `test/gradient.test.js`**

```js
import { describe, it, expect } from 'vitest';
import { waterGradientStops } from '../src/scene/gradient.js';
import { config } from '../src/config.js';

describe('waterGradientStops', () => {
  it('returns ascending offsets from 0 to 1 using the water colors', () => {
    const stops = waterGradientStops(config.water);
    expect(stops.map((s) => s.offset)).toEqual([0, 0.5, 1]);
    expect(stops[0].color).toBe(config.water.topColor);
    expect(stops[2].color).toBe(config.water.deepColor);
  });
});
```

- [ ] **Step 6: Run — expect FAIL** (`npm test -- gradient`)

- [ ] **Step 7: Write `src/scene/gradient.js`**

```js
export function waterGradientStops(water) {
  return [
    { offset: 0, color: water.topColor },
    { offset: 0.5, color: water.midColor },
    { offset: 1, color: water.deepColor },
  ];
}
```

- [ ] **Step 8: Run — expect PASS** (`npm test -- gradient`)

- [ ] **Step 9: Write `src/scene/waterLayer.js`** (Pixi/canvas, not unit-tested)

```js
import { Sprite, Texture } from 'pixi.js';
import { waterGradientStops } from './gradient.js';
import { hexWithAlpha } from '../util/color.js';

export function createWaterTexture(width, height, water) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  const grad = ctx.createLinearGradient(0, 0, 0, height);
  for (const s of waterGradientStops(water)) grad.addColorStop(s.offset, s.color);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  const sx = water.sun.x * width;
  const sy = water.sun.y * height;
  const sr = water.sun.radius * Math.max(width, height);
  const glow = ctx.createRadialGradient(sx, sy, 0, sx, sy, sr);
  glow.addColorStop(0, hexWithAlpha(water.sun.color, water.sun.intensity));
  glow.addColorStop(1, hexWithAlpha(water.sun.color, 0));
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);

  return Texture.from(canvas);
}

export function createWaterSprite(app, cfg) {
  const sprite = new Sprite(createWaterTexture(app.screen.width, app.screen.height, cfg.water));
  sprite.width = app.screen.width;
  sprite.height = app.screen.height;
  return sprite;
}
```

- [ ] **Step 10: Update `src/main.js` to add a `world` container with the water**

```js
import { Application, Container } from 'pixi.js';
import { config } from './config.js';
import { createWaterSprite } from './scene/waterLayer.js';

const app = new Application();
await app.init({
  background: config.water.deepColor,
  resizeTo: window,
  antialias: true,
  resolution: Math.min(window.devicePixelRatio || 1, 2),
  autoDensity: true,
});
document.getElementById('app').appendChild(app.canvas);

const world = new Container();
app.stage.addChild(world);

world.addChild(createWaterSprite(app, config));
```

- [ ] **Step 11: Verify visually**

Run: `npm run dev`
Expected: a vertical sunny-blue gradient (pale near top, deeper blue at bottom) with a soft bright sun glow near the top-center. No console errors.

- [ ] **Step 12: Commit**

```bash
git add -A
git commit -m "feat: procedural sunny-blue water gradient with sun glow"
```

---

### Task 3: Caustics / god-ray shimmer

**Files:**
- Create: `src/scene/noise.js`, `src/scene/caustics.js`
- Modify: `src/main.js`

**Interfaces:**
- Produces: `createCloudNoiseTexture(size) -> Texture`; `createCaustics(app, cfg) -> TilingSprite`; `stepCaustics(sprite, dtSec, cfg) -> void`.

- [ ] **Step 1: Write `src/scene/noise.js`** (shared soft-noise texture)

```js
import { Texture } from 'pixi.js';

export function createCloudNoiseTexture(size = 256) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  ctx.fillStyle = 'rgb(128,128,128)';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 140; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const r = 20 + Math.random() * 70;
    const col = Math.random() < 0.5 ? '255,255,255' : '0,0,0';
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(${col},0.18)`);
    g.addColorStop(1, `rgba(${col},0)`);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = Texture.from(c);
  tex.source.wrapMode = 'repeat';
  return tex;
}
```

- [ ] **Step 2: Write `src/scene/caustics.js`**

```js
import { TilingSprite } from 'pixi.js';
import { createCloudNoiseTexture } from './noise.js';

export function createCaustics(app, cfg) {
  const sprite = new TilingSprite({
    texture: createCloudNoiseTexture(256),
    width: app.screen.width,
    height: app.screen.height,
  });
  sprite.alpha = cfg.caustics.alpha;
  sprite.blendMode = cfg.caustics.blend;
  sprite.tileScale.set(cfg.caustics.scale);
  return sprite;
}

export function stepCaustics(sprite, dtSec, cfg) {
  sprite.tilePosition.x += cfg.caustics.speedX * 60 * dtSec;
  sprite.tilePosition.y += cfg.caustics.speedY * 60 * dtSec;
}
```

- [ ] **Step 3: Wire into `src/main.js`** — add caustics above water and animate it

Add imports:
```js
import { createCaustics, stepCaustics } from './scene/caustics.js';
```
After `world.addChild(createWaterSprite(app, config));` add:
```js
const caustics = createCaustics(app, config);
world.addChild(caustics);

app.ticker.add((ticker) => {
  const dtSec = ticker.deltaMS / 1000;
  stepCaustics(caustics, dtSec, config);
});
```

- [ ] **Step 4: Verify visually**

Run: `npm run dev`
Expected: a subtle, slowly-drifting light shimmer over the water (like sun caustics), not harsh. If too strong/weak, tune `config.caustics.alpha`.

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "feat: animated caustics / god-ray shimmer over water"
```

---

### Task 4: Vignette + depth-of-field edges overlay

**Files:**
- Create: `src/scene/vignette.js`
- Modify: `src/main.js`

**Interfaces:**
- Produces: `createVignette(app, cfg) -> Sprite` (full-screen, drawn on a non-displaced `overlay` container).

- [ ] **Step 1: Write `src/scene/vignette.js`**

```js
import { Sprite, Texture } from 'pixi.js';

export function createVignette(app, cfg) {
  const w = app.screen.width;
  const h = app.screen.height;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  const inner = cfg.vignette.innerRadius * Math.max(w, h);
  const outer = cfg.vignette.outerRadius * Math.max(w, h);
  const g = ctx.createRadialGradient(w / 2, h / 2, inner, w / 2, h / 2, outer);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, `rgba(0,20,40,${cfg.vignette.alpha})`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  const sprite = new Sprite(Texture.from(c));
  sprite.width = w;
  sprite.height = h;
  return sprite;
}
```

- [ ] **Step 2: Wire into `src/main.js`** — add an `overlay` container above `world`

Add import:
```js
import { createVignette } from './scene/vignette.js';
```
After `app.stage.addChild(world);` add:
```js
const overlay = new Container();
app.stage.addChild(overlay);
```
After the caustics block add:
```js
overlay.addChild(createVignette(app, config));
```

- [ ] **Step 3: Verify visually**

Run: `npm run dev`
Expected: screen edges darken/deepen toward a dreamy blue, drawing the eye to the sunlit center. Corners feel softly framed.

- [ ] **Step 4: Commit**

```bash
git add -A
git commit -m "feat: vignette overlay for depth and framing"
```

---

### Task 5: Ambient water wobble (displacement filter)

**Files:**
- Create: `src/scene/ambientDisplacement.js`
- Modify: `src/main.js`

**Interfaces:**
- Produces: `createAmbientDisplacement(app, cfg) -> { sprite, filter }`; `stepAmbientDisplacement(sys, dtSec, cfg) -> void`. The returned `filter` is pushed onto `world.filters`.

- [ ] **Step 1: Write `src/scene/ambientDisplacement.js`**

```js
import { Sprite, DisplacementFilter } from 'pixi.js';
import { createCloudNoiseTexture } from './noise.js';

export function createAmbientDisplacement(app, cfg) {
  const sprite = new Sprite(createCloudNoiseTexture(256));
  sprite.width = app.screen.width * 1.5;
  sprite.height = app.screen.height * 1.5;
  sprite.renderable = false; // its texture drives displacement; it must not draw
  app.stage.addChild(sprite); // added so its transform stays valid
  const filter = new DisplacementFilter({ sprite, scale: cfg.ripples.ambientScale });
  return { sprite, filter };
}

export function stepAmbientDisplacement(sys, dtSec, cfg) {
  const wrapX = sys.sprite.width / 3;
  const wrapY = sys.sprite.height / 3;
  sys.sprite.x = (sys.sprite.x + cfg.ripples.ambientSpeed.x * dtSec) % wrapX;
  sys.sprite.y = (sys.sprite.y + cfg.ripples.ambientSpeed.y * dtSec) % wrapY;
}
```

- [ ] **Step 2: Wire into `src/main.js`** — apply the filter to `world` and step it

Add import:
```js
import { createAmbientDisplacement, stepAmbientDisplacement } from './scene/ambientDisplacement.js';
```
After the `overlay` is created and before the ticker, add:
```js
const ambient = createAmbientDisplacement(app, config);
world.filters = [ambient.filter];
```
Inside the existing `app.ticker.add(...)` callback, add after `stepCaustics(...)`:
```js
  stepAmbientDisplacement(ambient, dtSec, config);
```

- [ ] **Step 3: Verify visually**

Run: `npm run dev`
Expected: the whole water scene now gently warps/breathes like real water viewed from below — subtle, continuous, never seasick. Tune `config.ripples.ambientScale` if too strong. **This completes the "beautiful empty water" (Phase 1).**

- [ ] **Step 4: Commit**

```bash
git add -A
git commit -m "feat: ambient water wobble via displacement filter"
```

---

### Task 6: Flower manifest generation

**Files:**
- Create: `scripts/manifest.js`, `scripts/gen-manifest.js`, `test/manifest.test.js`
- Modify: `package.json`

**Interfaces:**
- Produces: `buildManifest(fileNames) -> string[]` (image files only, sorted); `public/flowers/flowers.json` written by `gen-manifest.js`.

- [ ] **Step 1: Write failing test `test/manifest.test.js`**

```js
import { describe, it, expect } from 'vitest';
import { buildManifest } from '../scripts/manifest.js';

describe('buildManifest', () => {
  it('keeps only image files and sorts them', () => {
    const input = ['rose.png', 'flowers.json', '.gitkeep', 'b.webp', 'a.PNG', 'notes.txt'];
    expect(buildManifest(input)).toEqual(['a.PNG', 'b.webp', 'rose.png']);
  });

  it('returns an empty array when there are no images', () => {
    expect(buildManifest(['.gitkeep', 'flowers.json'])).toEqual([]);
  });
});
```

- [ ] **Step 2: Run — expect FAIL** (`npm test -- manifest`)

- [ ] **Step 3: Write `scripts/manifest.js`**

```js
export function buildManifest(fileNames) {
  return fileNames
    .filter((n) => /\.(png|webp)$/i.test(n))
    .sort((a, b) => a.localeCompare(b));
}
```

- [ ] **Step 4: Run — expect PASS** (`npm test -- manifest`)

- [ ] **Step 5: Write `scripts/gen-manifest.js`**

```js
import { readdirSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { buildManifest } from './manifest.js';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const flowersDir = join(root, 'public', 'flowers');
if (!existsSync(flowersDir)) mkdirSync(flowersDir, { recursive: true });

const manifest = buildManifest(readdirSync(flowersDir));
writeFileSync(join(flowersDir, 'flowers.json'), JSON.stringify(manifest, null, 2));
console.log(`gen-manifest: wrote flowers.json with ${manifest.length} flower(s).`);
```

- [ ] **Step 6: Add `gen` to the dev/build scripts in `package.json`**

Change `"dev"` and `"build"` to:
```json
    "dev": "npm run gen && vite",
    "build": "npm run gen && vite build",
```

- [ ] **Step 7: Run the generator and verify output**

Run: `npm run gen`
Expected: prints `gen-manifest: wrote flowers.json with 0 flower(s).` and creates `public/flowers/flowers.json` containing `[]`.

- [ ] **Step 8: Commit**

```bash
git add -A
git commit -m "feat: generate public/flowers/flowers.json manifest from dropped PNGs"
```

---

### Task 7: Flower field (static) with placeholder flowers

**Files:**
- Create: `src/util/rng.js`, `src/scene/flowerSpec.js`, `src/scene/flowers.js`, `test/rng.test.js`, `test/flowerSpec.test.js`
- Modify: `src/main.js`

**Interfaces:**
- Produces:
  - `mulberry32(seed) -> () => number` (deterministic rng in [0,1)).
  - `createFlowerSpecs(count, bounds, rng, cfg) -> Spec[]` where `bounds = { width, height, margin }` and each `Spec = { textureIndex, depth, x, y, scale, rotation, spin, baseVx, baseVy, vx, vy, bobAmp, bobFreq, bobPhase, bobOffset }`.
  - `loadFlowerTextures(app, cfg) -> Promise<Texture[]>` (real PNGs from manifest, else procedural placeholders).
  - `renderFlowerField(specs, textures, layers, cfg) -> Sprite[]` where `layers` is an array of 3 Containers (back→front).
  - `updateFlowerSprites(sprites, specs) -> void`.

- [ ] **Step 1: Write failing test `test/rng.test.js`**

```js
import { describe, it, expect } from 'vitest';
import { mulberry32 } from '../src/util/rng.js';

describe('mulberry32', () => {
  it('is deterministic for a given seed and stays in [0,1)', () => {
    const a = mulberry32(42);
    const b = mulberry32(42);
    for (let i = 0; i < 5; i++) {
      const v = a();
      expect(v).toBe(b());
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });
});
```

- [ ] **Step 2: Run — expect FAIL** (`npm test -- rng`)

- [ ] **Step 3: Write `src/util/rng.js`**

```js
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
```

- [ ] **Step 4: Run — expect PASS** (`npm test -- rng`)

- [ ] **Step 5: Write failing test `test/flowerSpec.test.js`**

```js
import { describe, it, expect } from 'vitest';
import { createFlowerSpecs } from '../src/scene/flowerSpec.js';
import { mulberry32 } from '../src/util/rng.js';
import { config } from '../src/config.js';

const bounds = { width: 1280, height: 720, margin: 120 };

describe('createFlowerSpecs', () => {
  it('creates the requested count within bounds', () => {
    const specs = createFlowerSpecs(30, bounds, mulberry32(1), config);
    expect(specs).toHaveLength(30);
    for (const s of specs) {
      expect(s.x).toBeGreaterThanOrEqual(0);
      expect(s.x).toBeLessThanOrEqual(bounds.width);
      expect(s.y).toBeGreaterThanOrEqual(0);
      expect(s.y).toBeLessThanOrEqual(bounds.height);
    }
  });

  it('distributes flowers across all depth layers', () => {
    const specs = createFlowerSpecs(30, bounds, mulberry32(2), config);
    const depths = new Set(specs.map((s) => s.depth));
    expect(depths).toEqual(new Set([0, 1, 2]));
  });

  it('gives each flower a drift speed within the configured range', () => {
    const specs = createFlowerSpecs(30, bounds, mulberry32(3), config);
    const { speedMin, speedMax } = config.flowers.drift;
    for (const s of specs) {
      const speed = Math.hypot(s.baseVx, s.baseVy);
      expect(speed).toBeGreaterThanOrEqual(speedMin - 1e-6);
      expect(speed).toBeLessThanOrEqual(speedMax + 1e-6);
    }
  });
});
```

- [ ] **Step 6: Run — expect FAIL** (`npm test -- flowerSpec`)

- [ ] **Step 7: Write `src/scene/flowerSpec.js` (`createFlowerSpecs` only for now)**

```js
const lerp = (a, b, t) => a + (b - a) * t;

export function createFlowerSpecs(count, bounds, rng, cfg) {
  const specs = [];
  const layers = cfg.flowers.depthLayers;
  for (let i = 0; i < count; i++) {
    const depth = i % layers;
    const speed = lerp(cfg.flowers.drift.speedMin, cfg.flowers.drift.speedMax, rng());
    const angle = rng() * Math.PI * 2;
    const baseVx = Math.cos(angle) * speed;
    const baseVy = Math.sin(angle) * speed;
    specs.push({
      textureIndex: Math.floor(rng() * 1000000),
      depth,
      x: rng() * bounds.width,
      y: rng() * bounds.height,
      scale: cfg.flowers.scaleByDepth[depth] * lerp(0.8, 1.2, rng()),
      rotation: rng() * Math.PI * 2,
      spin: lerp(cfg.flowers.spin.min, cfg.flowers.spin.max, rng()),
      baseVx,
      baseVy,
      vx: baseVx,
      vy: baseVy,
      bobAmp: lerp(cfg.flowers.bob.ampMin, cfg.flowers.bob.ampMax, rng()),
      bobFreq: lerp(cfg.flowers.bob.freqMin, cfg.flowers.bob.freqMax, rng()),
      bobPhase: rng() * Math.PI * 2,
      bobOffset: 0,
    });
  }
  return specs;
}
```

- [ ] **Step 8: Run — expect PASS** (`npm test -- flowerSpec`)

- [ ] **Step 9: Write `src/scene/flowers.js`** (Pixi; loads PNGs or draws placeholders)

```js
import { Assets, Sprite, Graphics, BlurFilter } from 'pixi.js';

const PLACEHOLDER_PALETTE = ['#ff8fb1', '#ffd166', '#f7f7ff', '#c792ea', '#ff6b6b', '#fca5f1'];

function createPlaceholderTextures(app, count, cfg) {
  const textures = [];
  for (let i = 0; i < count; i++) {
    const g = new Graphics();
    const petals = 6 + (i % 3);
    const color = PLACEHOLDER_PALETTE[i % PLACEHOLDER_PALETTE.length];
    for (let p = 0; p < petals; p++) {
      const a = (p / petals) * Math.PI * 2;
      g.ellipse(Math.cos(a) * 26, Math.sin(a) * 26, 16, 26).fill({ color, alpha: 0.95 });
    }
    g.circle(0, 0, 16).fill('#ffcf33');
    textures.push(app.renderer.generateTexture({ target: g, antialias: true }));
    g.destroy();
  }
  return textures;
}

export async function loadFlowerTextures(app, cfg) {
  const base = import.meta.env.BASE_URL;
  let names = [];
  try {
    const res = await fetch(`${base}flowers/flowers.json`);
    if (res.ok) names = await res.json();
  } catch {
    names = [];
  }
  if (!names.length) return createPlaceholderTextures(app, 6, cfg);
  return Promise.all(names.map((n) => Assets.load(`${base}flowers/${n}`)));
}

export function renderFlowerField(specs, textures, layers, cfg) {
  const sprites = [];
  for (const spec of specs) {
    const tex = textures[spec.textureIndex % textures.length];
    const sp = new Sprite(tex);
    sp.anchor.set(0.5);
    const targetPx = cfg.flowers.sizePx * spec.scale;
    sp.scale.set(targetPx / Math.max(tex.width, tex.height));
    sp.alpha = cfg.flowers.alphaByDepth[spec.depth];
    sp.tint = cfg.flowers.tintByDepth[spec.depth];
    const blur = cfg.flowers.blurByDepth[spec.depth];
    if (blur > 0) sp.filters = [new BlurFilter({ strength: blur })];
    layers[spec.depth].addChild(sp);
    sprites.push(sp);
  }
  return sprites;
}

export function updateFlowerSprites(sprites, specs) {
  for (let i = 0; i < sprites.length; i++) {
    const sp = sprites[i];
    const spec = specs[i];
    sp.x = spec.x;
    sp.y = spec.y + spec.bobOffset;
    sp.rotation = spec.rotation;
  }
}
```

- [ ] **Step 10: Wire into `src/main.js`** — build depth layers, specs, sprites

Add imports:
```js
import { Container } from 'pixi.js'; // ensure Container is imported (already is)
import { mulberry32 } from './util/rng.js';
import { createFlowerSpecs } from './scene/flowerSpec.js';
import { loadFlowerTextures, renderFlowerField, updateFlowerSprites } from './scene/flowers.js';
```
After the caustics `world.addChild(...)` and before `world.filters = [...]`, add:
```js
const flowerLayers = [new Container(), new Container(), new Container()];
for (const layer of flowerLayers) world.addChild(layer);

const bounds = { width: app.screen.width, height: app.screen.height, margin: 120 };
const textures = await loadFlowerTextures(app, config);
const flowerSpecs = createFlowerSpecs(config.flowers.baseCount, bounds, mulberry32(7), config);
const flowerSprites = renderFlowerField(flowerSpecs, textures, flowerLayers, config);
updateFlowerSprites(flowerSprites, flowerSpecs);
```

- [ ] **Step 11: Verify visually**

Run: `npm run dev`
Expected: colorful placeholder flowers scattered densely across the screen at three visible sizes (small/blurred in back, large/sharp in front), floating over the water, still (no motion yet). No console errors.

- [ ] **Step 12: Commit**

```bash
git add -A
git commit -m "feat: depth-layered flower field with placeholder textures"
```

---

### Task 8: Idle drift, bob, spin, and edge wrap

**Files:**
- Modify: `src/scene/flowerSpec.js`, `test/flowerSpec.test.js`, `src/main.js`

**Interfaces:**
- Produces: `stepFlowerSpec(spec, dtSec, timeSec, bounds, cfg) -> spec` (mutates + returns): eases `vx/vy` toward `baseVx/baseVy`, integrates position, wraps around `bounds` (± `margin`), advances `rotation` by `spin`, sets `bobOffset`.

- [ ] **Step 1: Add failing tests to `test/flowerSpec.test.js`**

```js
import { stepFlowerSpec } from '../src/scene/flowerSpec.js';

describe('stepFlowerSpec', () => {
  const baseBounds = { width: 100, height: 100, margin: 10 };

  it('advances position by velocity * dtSec', () => {
    const spec = makeSpec({ x: 10, y: 10, baseVx: 20, baseVy: 0, vx: 20, vy: 0 });
    stepFlowerSpec(spec, 0.5, 0, baseBounds, config);
    expect(spec.x).toBeCloseTo(20, 5);
  });

  it('wraps x around the right edge', () => {
    const spec = makeSpec({ x: 109, y: 10, baseVx: 20, baseVy: 0, vx: 20, vy: 0 });
    stepFlowerSpec(spec, 0.5, 0, baseBounds, config); // x -> 119, > width+margin(110)
    expect(spec.x).toBeCloseTo(119 - (baseBounds.width + 2 * baseBounds.margin), 5);
  });

  it('eases a disturbed velocity back toward the base drift', () => {
    const spec = makeSpec({ x: 50, y: 50, baseVx: 5, baseVy: 0, vx: 105, vy: 0 });
    stepFlowerSpec(spec, 0.1, 0, baseBounds, config);
    expect(spec.vx).toBeLessThan(105);
    expect(spec.vx).toBeGreaterThan(5);
  });

  it('sets bobOffset from amplitude and phase', () => {
    const spec = makeSpec({ x: 50, y: 50, bobAmp: 10, bobFreq: 0.25, bobPhase: 0 });
    stepFlowerSpec(spec, 0.016, 1, baseBounds, config); // sin(2π*0.25*1)=sin(π/2)=1
    expect(spec.bobOffset).toBeCloseTo(10, 5);
  });
});

function makeSpec(overrides) {
  return {
    textureIndex: 0, depth: 0, x: 0, y: 0, scale: 1, rotation: 0, spin: 0,
    baseVx: 0, baseVy: 0, vx: 0, vy: 0, bobAmp: 0, bobFreq: 0, bobPhase: 0, bobOffset: 0,
    ...overrides,
  };
}
```

- [ ] **Step 2: Run — expect FAIL** (`stepFlowerSpec is not a function`) (`npm test -- flowerSpec`)

- [ ] **Step 3: Add `stepFlowerSpec` to `src/scene/flowerSpec.js`**

```js
export function stepFlowerSpec(spec, dtSec, timeSec, bounds, cfg) {
  const k = Math.min(1, cfg.repulsion.springBack * dtSec);
  spec.vx += (spec.baseVx - spec.vx) * k;
  spec.vy += (spec.baseVy - spec.vy) * k;

  spec.x += spec.vx * dtSec;
  spec.y += spec.vy * dtSec;

  const spanX = bounds.width + 2 * bounds.margin;
  const spanY = bounds.height + 2 * bounds.margin;
  if (spec.x < -bounds.margin) spec.x += spanX;
  if (spec.x > bounds.width + bounds.margin) spec.x -= spanX;
  if (spec.y < -bounds.margin) spec.y += spanY;
  if (spec.y > bounds.height + bounds.margin) spec.y -= spanY;

  spec.rotation += spec.spin * dtSec;
  spec.bobOffset = spec.bobAmp * Math.sin(2 * Math.PI * spec.bobFreq * timeSec + spec.bobPhase);
  return spec;
}
```

- [ ] **Step 4: Run — expect PASS** (`npm test -- flowerSpec`)

- [ ] **Step 5: Wire into `src/main.js`** — step + update flowers each frame

Add import:
```js
import { createFlowerSpecs, stepFlowerSpec } from './scene/flowerSpec.js';
```
(replacing the existing `createFlowerSpecs`-only import).

Add a running clock and per-frame stepping. Inside the `app.ticker.add((ticker) => { ... })` callback, after the ambient step add:
```js
  elapsed += dtSec;
  for (const spec of flowerSpecs) stepFlowerSpec(spec, dtSec, elapsed, bounds, config);
  updateFlowerSprites(flowerSprites, flowerSpecs);
```
And declare the clock just before the ticker:
```js
let elapsed = 0;
```

- [ ] **Step 6: Verify visually**

Run: `npm run dev`
Expected: flowers now drift slowly in varied directions, bob up and down gently, and rotate slowly; when one leaves an edge it reappears on the opposite side. The field feels alive and endless. **This completes the flower field (Phase 2).**

- [ ] **Step 7: Commit**

```bash
git add -A
git commit -m "feat: idle flower drift, bob, spin, and edge wrap"
```

---

### Task 9: Cursor ripples (second displacement filter)

**Files:**
- Create: `src/input/ripples.js`, `src/input/pointer.js`, `src/input/cursorDisplacement.js`, `test/ripples.test.js`
- Modify: `src/main.js`

**Interfaces:**
- Produces:
  - `spawnRipple(x, y, cfg) -> { x, y, age, life }`; `stepRipples(ripples, dtSec, cfg) -> Ripple[]`; `rippleRadius(r, cfg) -> number`; `rippleAlpha(r, cfg) -> number`.
  - `attachPointer(canvas, { onMove, onLeave }) -> detachFn`.
  - `createCursorDisplacement(app, cfg) -> sys` (has `.filter`); `drawCursorDisplacement(sys, ripples, cfg) -> void`.

- [ ] **Step 1: Write failing test `test/ripples.test.js`**

```js
import { describe, it, expect } from 'vitest';
import { spawnRipple, stepRipples, rippleRadius, rippleAlpha } from '../src/input/ripples.js';
import { config } from '../src/config.js';

describe('ripples', () => {
  it('spawns a ripple at age 0 with the configured life', () => {
    const r = spawnRipple(5, 8, config);
    expect(r).toMatchObject({ x: 5, y: 8, age: 0, life: config.ripples.ring.life });
  });

  it('ages ripples and culls expired ones', () => {
    const started = [spawnRipple(0, 0, config)];
    const stepped = stepRipples(started, config.ripples.ring.life + 0.01, config);
    expect(stepped).toHaveLength(0);
  });

  it('grows radius with age and fades alpha to 0 at end of life', () => {
    const r = { x: 0, y: 0, age: config.ripples.ring.life / 2, life: config.ripples.ring.life };
    expect(rippleRadius(r, config)).toBeCloseTo((config.ripples.ring.life / 2) * config.ripples.ring.speed, 5);
    const dead = { x: 0, y: 0, age: config.ripples.ring.life, life: config.ripples.ring.life };
    expect(rippleAlpha(dead, config)).toBe(0);
  });

  it('caps the number of stored ripples', () => {
    let list = [];
    for (let i = 0; i < config.ripples.maxRipples + 20; i++) list.push(spawnRipple(i, i, config));
    list = stepRipples(list, 0.001, config);
    expect(list.length).toBeLessThanOrEqual(config.ripples.maxRipples);
  });
});
```

- [ ] **Step 2: Run — expect FAIL** (`npm test -- ripples`)

- [ ] **Step 3: Write `src/input/ripples.js`**

```js
export function spawnRipple(x, y, cfg) {
  return { x, y, age: 0, life: cfg.ripples.ring.life };
}

export function stepRipples(ripples, dtSec, cfg) {
  const next = [];
  for (const r of ripples) {
    const age = r.age + dtSec;
    if (age < r.life) next.push({ ...r, age });
  }
  return next.length > cfg.ripples.maxRipples ? next.slice(-cfg.ripples.maxRipples) : next;
}

export function rippleRadius(r, cfg) {
  return r.age * cfg.ripples.ring.speed;
}

export function rippleAlpha(r, cfg) {
  const t = r.age / r.life;
  return Math.max(0, 1 - t) * cfg.ripples.ring.strength;
}
```

- [ ] **Step 4: Run — expect PASS** (`npm test -- ripples`)

- [ ] **Step 5: Write `src/input/pointer.js`** (DOM; unifies mouse + touch via pointer events)

```js
export function attachPointer(canvas, handlers) {
  const toLocal = (e) => {
    const rect = canvas.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  };
  const onMove = (e) => handlers.onMove(toLocal(e));
  const onLeave = () => handlers.onLeave();
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerdown', onMove);
  canvas.addEventListener('pointerleave', onLeave);
  return () => {
    canvas.removeEventListener('pointermove', onMove);
    canvas.removeEventListener('pointerdown', onMove);
    canvas.removeEventListener('pointerleave', onLeave);
  };
}
```

- [ ] **Step 6: Write `src/input/cursorDisplacement.js`** (canvas-backed displacement map; avoids version-fragile render-to-texture)

```js
import { Sprite, Texture, DisplacementFilter } from 'pixi.js';
import { rippleRadius, rippleAlpha } from './ripples.js';

export function createCursorDisplacement(app, cfg) {
  const scaleDown = 2;
  const w = Math.max(1, Math.ceil(app.screen.width / scaleDown));
  const h = Math.max(1, Math.ceil(app.screen.height / scaleDown));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = 'rgb(128,128,128)';
  ctx.fillRect(0, 0, w, h);

  const texture = Texture.from(canvas);
  const sprite = new Sprite(texture);
  sprite.width = app.screen.width;
  sprite.height = app.screen.height;
  sprite.renderable = false;
  app.stage.addChild(sprite);

  const filter = new DisplacementFilter({ sprite, scale: cfg.ripples.cursorScale });
  return { sprite, filter, canvas, ctx, texture, scaleDown };
}

export function drawCursorDisplacement(sys, ripples, cfg) {
  const { ctx, canvas, texture, scaleDown: s } = sys;
  ctx.fillStyle = 'rgb(128,128,128)';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  for (const r of ripples) {
    const radius = rippleRadius(r, cfg) / s;
    const th = cfg.ripples.ring.thickness / s;
    const alpha = rippleAlpha(r, cfg);
    if (alpha <= 0 || radius <= 0) continue;
    const x = r.x / s;
    const y = r.y / s;
    const inner = Math.max(0, radius - th);
    const grad = ctx.createRadialGradient(x, y, inner, x, y, radius + th);
    grad.addColorStop(0, 'rgba(128,128,128,0)');
    grad.addColorStop(0.5, `rgba(255,255,255,${0.5 * alpha})`);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, radius + th, 0, Math.PI * 2);
    ctx.fill();
  }
  texture.source.update();
}
```

- [ ] **Step 7: Wire into `src/main.js`** — pointer, ripple state, second filter, per-frame draw

Add imports:
```js
import { spawnRipple, stepRipples } from './input/ripples.js';
import { attachPointer } from './input/pointer.js';
import { createCursorDisplacement, drawCursorDisplacement } from './input/cursorDisplacement.js';
```
After `const ambient = createAmbientDisplacement(app, config);` change the filter line to stack both filters, and set up ripple state + pointer:
```js
const cursorDisp = createCursorDisplacement(app, config);
world.filters = [ambient.filter, cursorDisp.filter];

let ripples = [];
let pointer = { x: -9999, y: -9999, active: false };
let lastRippleAt = 0;

attachPointer(app.canvas, {
  onMove: (p) => {
    pointer = { x: p.x, y: p.y, active: true };
    if (elapsed * 1000 - lastRippleAt >= config.ripples.spawnIntervalMs) {
      ripples.push(spawnRipple(p.x, p.y, config));
      lastRippleAt = elapsed * 1000;
    }
  },
  onLeave: () => { pointer.active = false; },
});
```
(Move the `let elapsed = 0;` declaration above this block so it is defined.)

Inside the ticker callback, after the flower stepping, add:
```js
  ripples = stepRipples(ripples, dtSec, config);
  drawCursorDisplacement(cursorDisp, ripples, config);
```

- [ ] **Step 8: Verify visually (mouse + touch)**

Run: `npm run dev`
Expected: moving the cursor sends visible ripple distortions rolling across the water and flowers, trailing the pointer and fading out. In browser devtools device-emulation (touch), dragging produces the same. Tune `config.ripples.cursorScale` / `ring.*` for taste.

- [ ] **Step 9: Commit**

```bash
git add -A
git commit -m "feat: cursor-driven water ripples via second displacement filter"
```

---

### Task 10: Cursor repulsion — flowers part around the pointer

**Files:**
- Create: `src/input/repulsion.js`, `test/repulsion.test.js`
- Modify: `src/main.js`

**Interfaces:**
- Produces: `repulsionForce(fx, fy, px, py, radius, strength) -> { x, y }` — zero beyond `radius`, points away from the pointer, magnitude scales with linear falloff (max at center).

- [ ] **Step 1: Write failing test `test/repulsion.test.js`**

```js
import { describe, it, expect } from 'vitest';
import { repulsionForce } from '../src/input/repulsion.js';

describe('repulsionForce', () => {
  it('is zero when the flower is beyond the radius', () => {
    expect(repulsionForce(200, 0, 0, 0, 150, 900)).toEqual({ x: 0, y: 0 });
  });

  it('points away from the pointer', () => {
    const f = repulsionForce(10, 0, 0, 0, 150, 900); // flower right of pointer
    expect(f.x).toBeGreaterThan(0);
    expect(f.y).toBeCloseTo(0, 5);
  });

  it('is stronger closer to the pointer (linear falloff)', () => {
    const near = repulsionForce(10, 0, 0, 0, 150, 900);
    const far = repulsionForce(140, 0, 0, 0, 150, 900);
    expect(Math.hypot(near.x, near.y)).toBeGreaterThan(Math.hypot(far.x, far.y));
  });

  it('returns zero at exactly the pointer position (no divide-by-zero)', () => {
    expect(repulsionForce(0, 0, 0, 0, 150, 900)).toEqual({ x: 0, y: 0 });
  });
});
```

- [ ] **Step 2: Run — expect FAIL** (`npm test -- repulsion`)

- [ ] **Step 3: Write `src/input/repulsion.js`**

```js
export function repulsionForce(fx, fy, px, py, radius, strength) {
  const dx = fx - px;
  const dy = fy - py;
  const dist = Math.hypot(dx, dy);
  if (dist === 0 || dist >= radius) return { x: 0, y: 0 };
  const falloff = 1 - dist / radius;
  const mag = strength * falloff;
  return { x: (dx / dist) * mag, y: (dy / dist) * mag };
}
```

- [ ] **Step 4: Run — expect PASS** (`npm test -- repulsion`)

- [ ] **Step 5: Wire into `src/main.js`** — apply repulsion impulse before stepping each flower

Add import:
```js
import { repulsionForce } from './input/repulsion.js';
```
In the ticker, replace the flower-stepping loop with one that applies repulsion first:
```js
  elapsed += dtSec;
  for (const spec of flowerSpecs) {
    if (pointer.active) {
      const f = repulsionForce(
        spec.x, spec.y, pointer.x, pointer.y,
        config.repulsion.radius, config.repulsion.strength,
      );
      spec.vx += f.x * dtSec;
      spec.vy += f.y * dtSec;
    }
    stepFlowerSpec(spec, dtSec, elapsed, bounds, config);
  }
  updateFlowerSprites(flowerSprites, flowerSpecs);
```

- [ ] **Step 6: Verify visually**

Run: `npm run dev`
Expected: as the cursor moves through the field, nearby flowers push outward and part around it, then drift gently back into place once the cursor passes. Combined with the ripples, the surface feels genuinely disturbed. **This completes interactivity (Phase 3).**

- [ ] **Step 7: Commit**

```bash
git add -A
git commit -m "feat: cursor repulsion so flowers part around the pointer"
```

---

### Task 11: Responsive resize, mobile scaling, reduced-motion

**Files:**
- Create: `src/responsive/viewport.js`, `test/viewport.test.js`
- Modify: `src/main.js`

**Interfaces:**
- Produces: `flowerCountForViewport(w, h, cfg) -> number` (scales with sqrt of area vs reference, floored at `minCount`); `prefersReducedMotion(matchMediaFn) -> boolean`.

- [ ] **Step 1: Write failing test `test/viewport.test.js`**

```js
import { describe, it, expect } from 'vitest';
import { flowerCountForViewport, prefersReducedMotion } from '../src/responsive/viewport.js';
import { config } from '../src/config.js';

describe('flowerCountForViewport', () => {
  it('returns ~baseCount at the reference viewport', () => {
    const n = flowerCountForViewport(1280, 720, config);
    expect(n).toBe(config.flowers.baseCount);
  });

  it('scales down on small screens but never below minCount', () => {
    const small = flowerCountForViewport(360, 640, config);
    expect(small).toBeGreaterThanOrEqual(config.flowers.minCount);
    expect(small).toBeLessThan(config.flowers.baseCount);
  });

  it('scales up on large screens', () => {
    expect(flowerCountForViewport(2560, 1440, config)).toBeGreaterThan(config.flowers.baseCount);
  });
});

describe('prefersReducedMotion', () => {
  const mm = (matches) => () => ({ matches });
  it('reads the media query result', () => {
    expect(prefersReducedMotion(mm(true))).toBe(true);
    expect(prefersReducedMotion(mm(false))).toBe(false);
  });
  it('is false when matchMedia is unavailable', () => {
    expect(prefersReducedMotion(undefined)).toBe(false);
  });
});
```

- [ ] **Step 2: Run — expect FAIL** (`npm test -- viewport`)

- [ ] **Step 3: Write `src/responsive/viewport.js`**

```js
export function flowerCountForViewport(w, h, cfg) {
  const ratio = (w * h) / cfg.flowers.referenceArea;
  const count = Math.round(cfg.flowers.baseCount * Math.sqrt(ratio));
  return Math.max(cfg.flowers.minCount, count);
}

export function prefersReducedMotion(matchMediaFn) {
  try {
    return !!matchMediaFn && matchMediaFn('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}
```

- [ ] **Step 4: Run — expect PASS** (`npm test -- viewport`)

- [ ] **Step 5: Use `flowerCountForViewport` for the initial spawn in `src/main.js`**

Add import:
```js
import { flowerCountForViewport, prefersReducedMotion } from './responsive/viewport.js';
```
Replace the spec-creation line:
```js
const flowerCount = flowerCountForViewport(app.screen.width, app.screen.height, config);
const flowerSpecs = createFlowerSpecs(flowerCount, bounds, mulberry32(7), config);
```

- [ ] **Step 6: Gate motion on reduced-motion in `src/main.js`**

Just before the ticker, compute the flag and only spawn ripples / run heavy motion when motion is allowed:
```js
const motionOn = !prefersReducedMotion(window.matchMedia?.bind(window)) && !config.motion.forceReducedMotion;
```
In the pointer `onMove`, guard ripple spawning with `if (motionOn && ...)`. In the ticker, wrap the caustics/ambient/flower-step/ripple updates so that when `motionOn` is false you still call `updateFlowerSprites` once but skip the per-frame stepping:
```js
app.ticker.add((ticker) => {
  const dtSec = ticker.deltaMS / 1000;
  if (!motionOn) return;
  stepCaustics(caustics, dtSec, config);
  stepAmbientDisplacement(ambient, dtSec, config);
  elapsed += dtSec;
  for (const spec of flowerSpecs) {
    if (pointer.active) {
      const f = repulsionForce(spec.x, spec.y, pointer.x, pointer.y, config.repulsion.radius, config.repulsion.strength);
      spec.vx += f.x * dtSec;
      spec.vy += f.y * dtSec;
    }
    stepFlowerSpec(spec, dtSec, elapsed, bounds, config);
  }
  updateFlowerSprites(flowerSprites, flowerSpecs);
  ripples = stepRipples(ripples, dtSec, config);
  drawCursorDisplacement(cursorDisp, ripples, config);
});
```

- [ ] **Step 7: Handle window resize in `src/main.js`**

Because `resizeTo: window` resizes the renderer, but our full-screen sprites/canvas maps are sized once, do a simple full reload on resize (debounced) to rebuild size-dependent textures. Add at the end of `main.js`:
```js
let resizeTimer;
window.addEventListener('resize', () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => window.location.reload(), 250);
});
```

- [ ] **Step 8: Verify visually**

Run: `npm run dev`, then:
- Resize the window → after ~¼s it rebuilds cleanly at the new size (no stretched/clipped water).
- Emulate a small mobile viewport → fewer flowers, still dense.
- In devtools, enable "Emulate CSS prefers-reduced-motion: reduce" and reload → the scene is calm/near-static (no drift/ripples), but flowers still render.
**This completes polish (Phase 4).**

- [ ] **Step 9: Commit**

```bash
git add -A
git commit -m "feat: responsive flower count, resize rebuild, reduced-motion support"
```

---

### Task 12: Production build + GitHub Pages readiness

**Files:**
- Create: `README.md`
- Verify: `vite.config.js` (`base`), `dist/` output

- [ ] **Step 1: Run the full test suite — expect all PASS**

Run: `npm test`
Expected: every test file (config, color, gradient, manifest, rng, flowerSpec, ripples, repulsion, viewport) passes.

- [ ] **Step 2: Run a production build**

Run: `npm run build`
Expected: `gen-manifest` runs, then Vite writes a `dist/` folder with `index.html`, hashed JS, and `flowers/` (including `flowers.json`). No build errors.

- [ ] **Step 3: Preview the production build with the base path**

Run: `npm run preview`
Expected: the served URL includes `/landing/`; open it and confirm the full experience works (water, flowers, ripples, repulsion) identically to dev. Asset requests under `/landing/flowers/...` return 200.

- [ ] **Step 4: Write `README.md`**

```markdown
# Jasper Ding — landing

Interactive underwater-flowers backdrop. Full-screen sunlit water seen from
below, blanketed in drifting flowers that part and ripple around the cursor.
Built with PixiJS v8 + Vite.

## Develop
```
npm install
npm run dev
```

## Add your flowers
Drop transparent-background flower PNGs into `public/flowers/`. The manifest is
regenerated automatically on `npm run dev` / `npm run build`. With no PNGs, the
page renders procedural placeholder flowers.

## Build & deploy
```
npm run build     # outputs dist/ (base path /landing/)
```
Deploy `dist/` to GitHub Pages (repo `jasperdingg/landing`). If the repo/site
path changes, update `base` in `vite.config.js`.

## Tuning
All visual/motion parameters live in `src/config.js`.
```

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "docs: add README; verify production build and GitHub Pages base path"
```

---

## Notes for the implementer

- **PixiJS v8 sanity checks:** `app.init` is async; the canvas is `app.canvas` (not `app.view`); ticker callbacks receive a `Ticker` — use `ticker.deltaMS`; `DisplacementFilter` takes `{ sprite, scale }`; `renderer.generateTexture({ target })` takes an options object; a canvas-backed `Texture` is re-uploaded with `texture.source.update()`.
- **If ripples/wobble look wrong:** the displacement *sprites* are intentionally `renderable = false` (their texture drives the filter; they must not draw). Do not remove them from the stage — their transform must stay valid.
- **Tune, don't rewrite:** strengths/speeds/counts/colors are all in `src/config.js`. Prefer adjusting values there over changing engine code.
```
