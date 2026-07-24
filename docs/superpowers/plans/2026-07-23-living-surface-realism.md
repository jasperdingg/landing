# Living Surface Realism Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** One CPU-side water height field drives every object on the pond — mesh-bending lily pads with droplets and glints, koi feed events, caustic occlusion, gusts, entrance choreography — per the spec in `docs/superpowers/specs/2026-07-23-living-surface-realism-design.md`.

**Architecture:** A pure module `waterField.js` composes ambient waves + ripple rings + fish bulges + gust fronts into `heightAt`/`slopeAt`/`flowAt`. Pad sprites become MeshPlanes whose vertices sample the field (bend), with glint/meniscus/droplet child layers. Spawning switches from uniform scatter to colonies with keep-out zones. The pond shader gains an occlusion texture. All motion features run only when `motionOn` (existing reduced-motion gate).

**Tech Stack:** PixiJS 8.19.0, Vite 8, Vitest 4 (`npm test` runs `vitest run`), plain JS ES modules. No new dependencies.

## Global Constraints

- Pure logic modules (anything under test) must NOT import `pixi.js` — that's why every test in `test/` runs in plain node. Follow the existing split: pure spec/math modules + thin pixi render modules.
- All tunables go in `src/config.js`, matching its existing flat-group style and comment tone.
- Deploy story unchanged: Vite `base` stays `/landing/`; `npm run build` must keep working.
- Reduced-motion path (`motionOn === false` in `src/main.js`) must still render a correct static scene — new systems must not require the ticker to look right on first paint.
- Revert baseline is git tag `pre-realism-baseline` (commit `d554b71`). Commit after every task.
- Run all tests with `npm test`; a single file with `npx vitest run test/<file>.test.js`.
- Visual checks: dev server runs at `http://localhost:5173/landing/` (`npm run dev`). Screenshot with Playwright MCP or by eye; screenshots got reviewed after every visual task in past work — keep doing that.
- Fish state objects are mutated in place and exposed at `window.__pond` — keep that working.
- The first 3 entries of `flowerSpecs`/`flowerSprites` are the clickable link pads (`spec.letter === true`); they must remain plain `Sprite`s (hit-testing, tint, hover scale depend on it).

---

### Task 1: WaterField core — ambient waves + height/slope API

**Files:**
- Create: `src/scene/waterField.js`
- Test: `test/waterField.test.js`
- Modify: `src/config.js` (add `waterField` group after `ripples`)

**Interfaces:**
- Produces: `createWaterField(cfg)` → `{ time, update(dtSec), setRipples(ripples), setBulges(bulges), spawnGust(gust), heightAt(x, y), slopeAt(x, y), flowAt(x, y), gusts }`. All coordinates in screen px; `heightAt` returns signed px of surface lift; `slopeAt` returns `{ x, y }` gradient (px height per px distance); `flowAt` returns `{ x, y }` horizontal push in px/s² (zero until Task 3 adds gusts).
- Consumes: nothing (pure module).

- [ ] **Step 1: Write the failing test**

```js
// test/waterField.test.js
import { describe, it, expect } from 'vitest';
import { createWaterField } from '../src/scene/waterField.js';
import { config } from '../src/config.js';

describe('waterField ambient', () => {
  it('is deterministic for a given time and bounded by total ambient amplitude', () => {
    const f = createWaterField(config);
    f.update(3.7);
    const maxAmp = config.waterField.ambient.reduce((s, w) => s + w.amp, 0);
    for (let i = 0; i < 40; i++) {
      const x = (i * 173) % 1200;
      const y = (i * 97) % 800;
      const a = f.heightAt(x, y);
      expect(a).toBe(f.heightAt(x, y));
      expect(Math.abs(a)).toBeLessThanOrEqual(maxAmp + 1e-9);
    }
  });

  it('moves over time', () => {
    const f = createWaterField(config);
    const samples = new Set();
    for (let t = 0; t < 10; t += 1.3) {
      f.update(1.3);
      samples.add(f.heightAt(400, 300).toFixed(5));
    }
    expect(samples.size).toBeGreaterThan(4);
  });

  it('slopeAt matches the numerical derivative of heightAt', () => {
    const f = createWaterField(config);
    f.update(2.2);
    const e = config.waterField.slopeEpsilon;
    for (const [x, y] of [[100, 100], [640, 400], [900, 150]]) {
      const s = f.slopeAt(x, y);
      const nx = (f.heightAt(x + e, y) - f.heightAt(x - e, y)) / (2 * e);
      const ny = (f.heightAt(x, y + e) - f.heightAt(x, y - e)) / (2 * e);
      expect(s.x).toBeCloseTo(nx, 6);
      expect(s.y).toBeCloseTo(ny, 6);
    }
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run test/waterField.test.js`
Expected: FAIL — cannot find module `../src/scene/waterField.js`, and `config.waterField` undefined.

- [ ] **Step 3: Add config + minimal implementation**

In `src/config.js`, after the `ripples` group:

```js
  // One shared water surface: every floating object samples this field.
  // Ambient octaves are gentle directional swells; ripples/bulges/gusts
  // are injected by the systems that own them.
  waterField: {
    ambient: [
      { amp: 1.7, wavelength: 460, dirX: 1, dirY: 0.35, speed: 26 },
      { amp: 1.0, wavelength: 240, dirX: -0.6, dirY: 1, speed: 20 },
      { amp: 0.6, wavelength: 130, dirX: 0.2, dirY: -1, speed: 34 },
    ],
    rippleAmpPx: 5,     // crest height of a fresh cursor/fish ripple
    slopeEpsilon: 4,    // central-difference step for slopeAt (px)
  },
```

Create `src/scene/waterField.js`:

```js
// The pond's one living surface. Pure math (no pixi): composes ambient
// swells, the active ripple rings, fish bulges and gust fronts into a
// height field every floating object rides. Coordinates are screen px.
import { rippleRadius, rippleAlpha } from '../input/ripples.js';

const TWO_PI = Math.PI * 2;

export function createWaterField(cfg) {
  // normalize ambient wave directions once
  const ambient = cfg.waterField.ambient.map((w) => {
    const len = Math.hypot(w.dirX, w.dirY) || 1;
    return { ...w, dirX: w.dirX / len, dirY: w.dirY / len };
  });

  const field = {
    time: 0,
    ripples: [],
    bulges: [],
    gusts: [],
    cfg,
    update(dtSec) {
      field.time += dtSec;
      // gusts age here (Task 3); ripples/bulges are re-set each frame
    },
    setRipples(ripples) { field.ripples = ripples; },
    setBulges(bulges) { field.bulges = bulges; },
    spawnGust() {}, // Task 3
    heightAt(x, y) {
      let h = 0;
      for (const w of ambient) {
        const phase = ((x * w.dirX + y * w.dirY) - w.speed * field.time) * (TWO_PI / w.wavelength);
        h += w.amp * Math.sin(phase);
      }
      return h;
    },
    slopeAt(x, y) {
      const e = cfg.waterField.slopeEpsilon;
      return {
        x: (field.heightAt(x + e, y) - field.heightAt(x - e, y)) / (2 * e),
        y: (field.heightAt(x, y + e) - field.heightAt(x, y - e)) / (2 * e),
      };
    },
    flowAt() { return { x: 0, y: 0 }; }, // gust push, Task 3
  };
  return field;
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run test/waterField.test.js`
Expected: PASS (3 tests). Also run `npm test` — the full suite must stay green (config.test.js only asserts existing groups).

- [ ] **Step 5: Commit**

```bash
git add src/scene/waterField.js test/waterField.test.js src/config.js
git commit -m "feat: waterField core - shared ambient height field with slope API"
```

---

### Task 2: WaterField ripple rings with spatial culling

**Files:**
- Modify: `src/scene/waterField.js` (heightAt)
- Test: `test/waterField.test.js` (append)

**Interfaces:**
- Consumes: the live ripple array from `src/input/ripples.js` — objects `{ x, y, age, life }`, via the existing helpers `rippleRadius(r, cfg)` (= `age * cfg.ripples.ring.speed`) and `rippleAlpha(r, cfg)` (fades 1→0 over life, scaled by `ring.strength`).
- Produces: `heightAt` now includes ring waves; callers unchanged.

- [ ] **Step 1: Write the failing tests**

Append to `test/waterField.test.js`:

```js
describe('waterField ripples', () => {
  // zero out ambient so ripple contribution is isolated
  const flatCfg = {
    ...config,
    waterField: { ...config.waterField, ambient: [] },
  };

  it('peaks near the ring crest and is culled to zero far from it', () => {
    const f = createWaterField(flatCfg);
    const r = { x: 500, y: 400, age: 0.5, life: config.ripples.ring.life };
    f.setRipples([r]);
    const crest = 0.5 * config.ripples.ring.speed; // rippleRadius
    const atCrest = Math.abs(f.heightAt(500 + crest, 400));
    const farAway = Math.abs(f.heightAt(500 + crest + config.ripples.ring.thickness * 5, 400));
    expect(atCrest).toBeGreaterThan(0.5);
    expect(farAway).toBe(0);
  });

  it('a dead ripple (age >= life) contributes nothing', () => {
    const f = createWaterField(flatCfg);
    f.setRipples([{ x: 500, y: 400, age: config.ripples.ring.life, life: config.ripples.ring.life }]);
    const crest = config.ripples.ring.life * config.ripples.ring.speed;
    expect(f.heightAt(500 + crest, 400)).toBe(0);
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run test/waterField.test.js`
Expected: FAIL — `atCrest` is 0 (ripples not yet in heightAt).

- [ ] **Step 3: Implement ring waves inside `heightAt`**

In `waterField.js`, after the ambient loop inside `heightAt`:

```js
      const sigma = cfg.ripples.ring.thickness;
      const cull = sigma * 3;
      const ampPx = cfg.waterField.rippleAmpPx;
      for (const r of field.ripples) {
        const d = Math.hypot(x - r.x, y - r.y);
        const q = d - rippleRadius(r, cfg);
        if (q > cull || q < -cull) continue; // spatial cull: outside the ring band
        const a = rippleAlpha(r, cfg);
        if (a <= 0) continue;
        const n = q / sigma;
        // damped oscillation across the band: crest with a trailing trough
        h += ampPx * a * Math.exp(-n * n) * Math.cos(n * 2.2);
      }
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run test/waterField.test.js`
Expected: PASS. The slope-vs-numerical-derivative test still passes (slope is defined by central differences of the full heightAt, so it holds by construction — the test guards future refactors to analytic slopes).

- [ ] **Step 5: Commit**

```bash
git add src/scene/waterField.js test/waterField.test.js
git commit -m "feat: waterField ripple ring waves with spatial culling"
```

---

### Task 3: WaterField fish bulges + gust fronts + flow

**Files:**
- Modify: `src/scene/waterField.js`, `src/config.js` (add `gusts` group + `waterField.fishBulge`)
- Test: `test/waterField.test.js` (append)

**Interfaces:**
- Produces:
  - `setBulges(list)` — list of `{ x, y, amp, radius }` (px); gaussian mounds added to height.
  - `spawnGust({ originX, originY, dirX, dirY })` — pushes a gust `{ originX, originY, dirX, dirY, age: 0 }` onto `field.gusts`; `update(dt)` ages and expires them (`age >= cfg.gusts.life`).
  - `flowAt(x, y)` — horizontal push from active gusts, `{ x, y }` in px/s² (used as an acceleration on pad specs).
- Consumes: `cfg.gusts` (speed, width, ampPx, life, leanForce).

- [ ] **Step 1: Write the failing tests**

Append to `test/waterField.test.js`:

```js
describe('waterField bulges and gusts', () => {
  const flatCfg = { ...config, waterField: { ...config.waterField, ambient: [] } };

  it('a fish bulge lifts the surface at its center and fades with distance', () => {
    const f = createWaterField(flatCfg);
    f.setBulges([{ x: 300, y: 300, amp: 6, radius: 120 }]);
    expect(f.heightAt(300, 300)).toBeCloseTo(6, 5);
    expect(f.heightAt(300 + 120, 300)).toBeCloseTo(6 * Math.exp(-1), 5);
    expect(f.heightAt(300 + 600, 300)).toBeLessThan(0.01);
  });

  it('a gust front travels, pushes flow in its direction, and expires', () => {
    const f = createWaterField(flatCfg);
    f.spawnGust({ originX: 0, originY: 400, dirX: 1, dirY: 0 });
    expect(f.gusts).toHaveLength(1);
    f.update(1); // front is now at x = gusts.speed * 1
    const frontX = config.gusts.speed * 1;
    const onFront = f.flowAt(frontX, 400);
    const offFront = f.flowAt(frontX + config.gusts.width * 5, 400);
    expect(onFront.x).toBeGreaterThan(0);
    expect(Math.abs(onFront.x)).toBeGreaterThan(Math.abs(offFront.x));
    expect(Math.abs(f.heightAt(frontX, 400))).toBeGreaterThan(0.2);
    f.update(config.gusts.life); // age past life
    expect(f.gusts).toHaveLength(0);
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run test/waterField.test.js`
Expected: FAIL — bulges ignored, `spawnGust` is a no-op.

- [ ] **Step 3: Implement**

In `src/config.js`, after `waterField`:

```js
  // Occasional wind gusts: a wave-packet front sweeps the pond and the
  // pads lean together as it passes.
  gusts: {
    intervalMin: 20,
    intervalMax: 60,
    speed: 320,      // front travel px/s
    width: 240,      // gaussian half-width of the front band (px)
    ampPx: 5,        // surface lift at the front
    life: 7,         // seconds before the gust expires
    leanForce: 210,  // horizontal push on pads at the front (px/s^2)
  },
```

Add `fishBulge: { ampPx: 6, radius: 130 }` inside the `waterField` group (used by main.js in Task 6).

In `waterField.js`:

```js
    spawnGust({ originX, originY, dirX, dirY }) {
      const len = Math.hypot(dirX, dirY) || 1;
      field.gusts.push({ originX, originY, dirX: dirX / len, dirY: dirY / len, age: 0 });
    },
```

In `update(dtSec)`:

```js
      for (const g of field.gusts) g.age += dtSec;
      field.gusts = field.gusts.filter((g) => g.age < cfg.gusts.life);
```

In `heightAt`, after ripples:

```js
      for (const b of field.bulges) {
        const dn = Math.hypot(x - b.x, y - b.y) / b.radius;
        if (dn > 3) continue;
        h += b.amp * Math.exp(-dn * dn);
      }
      for (const g of field.gusts) {
        const along = (x - g.originX) * g.dirX + (y - g.originY) * g.dirY;
        const q = (along - cfg.gusts.speed * g.age) / cfg.gusts.width;
        if (q > 3 || q < -3) continue;
        const fade = Math.sin(Math.min(1, g.age / cfg.gusts.life) * Math.PI); // ramp in and out
        h += cfg.gusts.ampPx * fade * Math.exp(-q * q) * Math.cos(q * 2);
      }
```

Replace `flowAt`:

```js
    flowAt(x, y) {
      let fx = 0;
      let fy = 0;
      for (const g of field.gusts) {
        const along = (x - g.originX) * g.dirX + (y - g.originY) * g.dirY;
        const q = (along - cfg.gusts.speed * g.age) / cfg.gusts.width;
        if (q > 3 || q < -3) continue;
        const fade = Math.sin(Math.min(1, g.age / cfg.gusts.life) * Math.PI);
        const push = cfg.gusts.leanForce * fade * Math.exp(-q * q);
        fx += g.dirX * push;
        fy += g.dirY * push;
      }
      return { x: fx, y: fy };
    },
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npm test`
Expected: PASS, full suite green.

- [ ] **Step 5: Commit**

```bash
git add src/scene/waterField.js test/waterField.test.js src/config.js
git commit -m "feat: waterField fish bulges, gust fronts and gust flow"
```

---

### Task 4: Colony spawner with roles, keep-out zones and koi corridor

**Files:**
- Modify: `src/scene/flowerSpec.js` (new spawner alongside existing helpers), `src/config.js` (add `colonies` group)
- Test: `test/flowerSpec.test.js` (append; existing tests must stay green)

**Interfaces:**
- Produces: `createColonySpecs(count, bounds, rng, cfg, layout)` — same return shape as `createFlowerSpecs` (letters first, then ambient), with these additions on ambient specs: `role: 'pad' | 'flora'` (≈72% pads), `colony` (integer colony index; flora satellites share their colony's index). Homes are pinned after relaxation exactly like `createFlowerSpecs`. All existing spec fields (`radius`, `bobAmp`, `spin`, …) preserved because it reuses `baseSpec` internals via the exported building blocks.
- Consumes: `layout.avoid` boxes (existing mechanism — link-pad zones + the name keep-out box that main.js adds in Task 5); `cfg.colonies`.

- [ ] **Step 1: Write the failing tests**

Append to `test/flowerSpec.test.js` (it already imports `createFlowerSpecs`, `mulberry32`, `config` — add `createColonySpecs` to the import):

```js
describe('createColonySpecs', () => {
  const bounds = { width: 1400, height: 900 };
  const corridorBox = (cfg, b) => ({
    x: 0,
    y: b.height * cfg.colonies.corridorY,
    w: b.width,
    h: b.height * cfg.colonies.corridorH,
  });

  it('assigns roles with a pad majority and tags every ambient spec with a colony', () => {
    const specs = createColonySpecs(40, bounds, mulberry32(5), config, null);
    const pads = specs.filter((s) => s.role === 'pad');
    const flora = specs.filter((s) => s.role === 'flora');
    expect(pads.length + flora.length).toBe(40);
    expect(pads.length).toBeGreaterThan(flora.length);
    for (const s of specs) expect(Number.isInteger(s.colony)).toBe(true);
  });

  it('keeps homes out of avoid boxes and mostly out of the koi corridor', () => {
    const avoid = { x: 30, y: 20, w: 500, h: 260 }; // name zone
    const layout = { avoid: [avoid] };
    const specs = createColonySpecs(40, bounds, mulberry32(9), config, layout);
    const inBox = (s, b) => s.homeX > b.x && s.homeX < b.x + b.w && s.homeY > b.y && s.homeY < b.y + b.h;
    expect(specs.filter((s) => inBox(s, avoid)).length).toBe(0);
    const corridor = corridorBox(config, bounds);
    const inCorridor = specs.filter((s) => inBox(s, corridor)).length;
    expect(inCorridor / specs.length).toBeLessThan(0.15);
  });

  it('clusters members: most specs sit within colony spread of a colony anchor', () => {
    const specs = createColonySpecs(40, bounds, mulberry32(13), config, null);
    const byColony = new Map();
    for (const s of specs) {
      if (!byColony.has(s.colony)) byColony.set(s.colony, []);
      byColony.get(s.colony).push(s);
    }
    expect(byColony.size).toBeGreaterThan(2);
    for (const members of byColony.values()) {
      const cx = members.reduce((a, s) => a + s.homeX, 0) / members.length;
      const cy = members.reduce((a, s) => a + s.homeY, 0) / members.length;
      const near = members.filter((s) => Math.hypot(s.homeX - cx, s.homeY - cy) < config.colonies.spread * 2.5);
      expect(near.length / members.length).toBeGreaterThan(0.7);
    }
  });

  it('mixes mature and young pad scales', () => {
    const specs = createColonySpecs(40, bounds, mulberry32(21), config, null);
    const scales = specs.filter((s) => s.role === 'pad').map((s) => s.scale);
    expect(Math.max(...scales) / Math.min(...scales)).toBeGreaterThan(1.6);
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run test/flowerSpec.test.js`
Expected: FAIL — `createColonySpecs` is not exported.

- [ ] **Step 3: Add config + implementation**

In `src/config.js`, after `flowers`:

```js
  // Pads grow in colonies from shared rhizomes: clustered anchors, mature
  // pads with young ones beside them, blooms as satellites. The koi
  // corridor is a band of open water kept mostly pad-free.
  colonies: {
    padsPerColony: 7,
    spread: 150,          // gaussian offset of members around the anchor (px)
    floraShare: 0.28,     // fraction of ambient specs that are blooms/ferns
    matureScale: [0.9, 1.18],
    youngScale: [0.45, 0.7],
    youngShare: 0.35,     // fraction of pads that are young
    corridorY: 0.56,      // koi corridor top (fraction of height)
    corridorH: 0.2,       // corridor height (fraction of height)
    corridorKeep: 0.85,   // probability an anchor inside the corridor is rejected
  },
```

In `src/scene/flowerSpec.js`, export the new spawner (reuse the module's private `baseSpec`, `inBox`, `boxesOf`, `inAnyBox`, `lerp`, `clamp` — same file, so they're in scope). Insert after `createFlowerSpecs`:

```js
// Colony spawner: pads cluster around shared anchors like real waterlily
// colonies; blooms/ferns ride along as satellites. Same contract as
// createFlowerSpecs (letters first, then ambient with pinned homes) plus
// `role` ('pad' | 'flora') and `colony` (anchor index) on each ambient spec.
export function createColonySpecs(count, bounds, rng, cfg, layout = null) {
  const letters = layout && layout.points ? createFlowerSpecs(0, bounds, rng, cfg, layout) : [];

  const avoidBoxes = boxesOf(layout);
  const corridor = {
    x: 0,
    y: bounds.height * cfg.colonies.corridorY,
    w: bounds.width,
    h: bounds.height * cfg.colonies.corridorH,
  };
  const anchorCount = Math.max(3, Math.round(count / cfg.colonies.padsPerColony));
  const anchors = [];
  while (anchors.length < anchorCount) {
    const x = bounds.width * (0.06 + rng() * 0.88);
    const y = bounds.height * (0.06 + rng() * 0.88);
    if (inAnyBox(x, y, avoidBoxes)) continue;
    if (inBox(x, y, corridor) && rng() < cfg.colonies.corridorKeep) continue;
    anchors.push({ x, y });
  }

  // gaussian-ish offset from two uniform rolls
  const gauss = () => (rng() + rng() - 1) * cfg.colonies.spread * 1.6;

  const ambient = [];
  const layers = cfg.flowers.depthLayers;
  for (let i = 0; i < count; i++) {
    const colony = i % anchorCount;
    const a = anchors[colony];
    const depth = i % layers;
    const isFlora = rng() < cfg.colonies.floraShare;
    const young = !isFlora && rng() < cfg.colonies.youngShare;
    const range = isFlora
      ? [0.55, 0.85]
      : young ? cfg.colonies.youngScale : cfg.colonies.matureScale;
    const scale = cfg.flowers.scaleByDepth[depth] * lerp(range[0], range[1], rng());
    let x = a.x + gauss();
    let y = a.y + gauss();
    for (let tries = 0; tries < 24 && (inAnyBox(x, y, avoidBoxes) || (inBox(x, y, corridor) && rng() < cfg.colonies.corridorKeep)); tries++) {
      x = a.x + gauss();
      y = a.y + gauss();
    }
    x = clamp(x, 40, bounds.width - 40);
    y = clamp(y, 40, bounds.height - 40);
    const s = baseSpec(rng, cfg, depth, x, y, scale);
    s.role = isFlora ? 'flora' : 'pad';
    s.colony = colony;
    ambient.push(s);
  }

  // Relax into non-overlapping rest positions and pin homes — same recipe
  // as createFlowerSpecs so the tether spring works identically.
  for (let r = 0; r < 12; r++) {
    resolveFlowerCollisions(ambient, cfg);
    for (const s of ambient) {
      s.x = clamp(s.x, s.radius, bounds.width - s.radius);
      s.y = clamp(s.y, s.radius, bounds.height - s.radius);
      for (const box of avoidBoxes) {
        if (inBox(s.x, s.y, box)) {
          const cx = box.x + box.w / 2;
          s.x = s.x < cx ? box.x - s.radius : box.x + box.w + s.radius;
          s.x = clamp(s.x, s.radius, bounds.width - s.radius);
          break;
        }
      }
      s.vx = 0;
      s.vy = 0;
    }
  }
  for (const s of ambient) {
    s.homeX = s.x;
    s.homeY = s.y;
  }
  return [...letters, ...ambient];
}
```

Note: `createFlowerSpecs(0, …)` with a layout returns just the letter specs — that's the reuse, not duplication.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npm test`
Expected: PASS, including all pre-existing `flowerSpec` tests.

- [ ] **Step 5: Commit**

```bash
git add src/scene/flowerSpec.js test/flowerSpec.test.js src/config.js
git commit -m "feat: colony spawner with pad/flora roles, keep-out zones and koi corridor"
```

---

### Task 5: Role-aware rendering + name keep-out wired into main.js

**Files:**
- Modify: `src/scene/flowers.js` (role-aware texture pick), `src/main.js` (use `createColonySpecs`, pass names, add name keep-out box)

**Interfaces:**
- Consumes: `createColonySpecs` (Task 4), `loadFlowerTextures` already returns `{ textures, names }`.
- Produces: `renderFlowerField(specs, textures, layers, cfg, names = null)` — same return (array of `Sprite`s, index-matched to specs) but when `names` is given, specs with `role: 'pad'` draw only `lilypad-*`/`rimpad-*` textures and `role: 'flora'` draws only the rest. Link/letter specs (`spec.letter`) keep their exact `textureIndex` as today.

- [ ] **Step 1: Implement role-aware texture selection**

In `src/scene/flowers.js`, replace the body of `renderFlowerField`:

```js
export function renderFlowerField(specs, textures, layers, cfg, names = null) {
  const isPadName = (n) => n.startsWith('lilypad') || n.startsWith('rimpad');
  const padIdx = names ? names.map((n, i) => (isPadName(n) ? i : -1)).filter((i) => i >= 0) : null;
  const floraIdx = names ? names.map((n, i) => (!isPadName(n) ? i : -1)).filter((i) => i >= 0) : null;
  const sprites = [];
  for (const spec of specs) {
    let texIndex = spec.textureIndex % textures.length;
    if (!spec.letter && names && padIdx.length && floraIdx.length) {
      const pool = spec.role === 'flora' ? floraIdx : padIdx;
      texIndex = pool[spec.textureIndex % pool.length];
    }
    const tex = textures[texIndex];
    const sp = new Sprite(tex);
    sp.anchor.set(0.5);
    const targetPx = (spec.sizePx || cfg.flowers.sizePx) * spec.scale;
    sp.scale.set(targetPx / Math.max(tex.width, tex.height));
    sp.alpha = cfg.flowers.alphaByDepth[spec.depth];
    sp.tint = cfg.flowers.tintByDepth[spec.depth];
    layers[spec.depth].addChild(sp);
    sprites.push(sp);
  }
  return sprites;
}
```

(Specs without `role` — the legacy path — fall through to the old behavior because `names` defaults to null.)

- [ ] **Step 2: Wire into main.js**

In `src/main.js`:

1. Change the import: `import { createFlowerSpecs, stepFlowerSpec, resolveFlowerCollisions } from './scene/flowerSpec.js';` → add `createColonySpecs`.
2. Change `const { textures } = await loadFlowerTextures(app, config);` → `const { textures, names } = await loadFlowerTextures(app, config);`
3. Replace the comment block about uniform flora (lines ~90–92) and add a name keep-out box merged into the layout's avoid list. After `nameFontPx` is computed:

```js
// the name and its sub-line own the upper-left: nothing spawns beneath them
const nameZone = { x: 0, y: 0, w: 38 + nameFontPx * 7.2, h: nameFontPx * 2.4 };
```

4. Where `linkLayout` is built, append the zone: after the `linkLayout = { ... }` assignment add:

```js
if (linkLayout) linkLayout.avoid.push(nameZone);
else linkLayout = { avoid: [nameZone] };
```

(Note: `createFlowerSpecs(0, …)` inside `createColonySpecs` handles `layout.points` being undefined — the `letters` array is just empty. But links exist in prod: `points` is set.)

5. Replace `createFlowerSpecs(flowerCount, bounds, mulberry32(7), config, linkLayout)` with `createColonySpecs(flowerCount, bounds, mulberry32(7), config, linkLayout)`.
6. Delete the ambient-texture remap loop (`flowerSpecs[i].textureIndex %= floraTextureCount;` and its comment) — role pools make it obsolete — and keep the link spin/rotation loop.
7. Pass names: `renderFlowerField(flowerSpecs, textures, flowerLayers, config, names)`.

- [ ] **Step 3: Verify — tests + visual**

Run: `npm test` → PASS.
Run dev server (`npm run dev` if not already running), screenshot `http://localhost:5173/landing/`.
Expected: pads in visible clusters; a mostly-open horizontal band around 56–76% height; nothing under the name; link pads still in place, hoverable, clickable. Tune `colonies.spread` / `floraShare` / `flowers.baseCount` by eye if the pond looks too empty or too packed (aim ≈75% coverage outside the corridor).

- [ ] **Step 4: Commit**

```bash
git add src/scene/flowers.js src/main.js
git commit -m "feat: colony layout live - role-aware textures, name keep-out, koi corridor"
```

---

### Task 6: Pads ride the field — mesh bending, heave, field-driven bob, fish bulges

**Files:**
- Create: `src/scene/padBend.js` (pure vertex math), `src/scene/padMesh.js` (pixi wrapper)
- Modify: `src/scene/flowerSpec.js` (`stepFlowerSpec` optional field param), `src/main.js` (wiring), `src/config.js` (add `pads` group)
- Test: `test/padBend.test.js`, `test/flowerSpec.test.js` (append one test)

**Interfaces:**
- Produces:
  - `computeBentPositions(base, out, worldX, worldY, scale, slopeCenter, sampleSlope, bendPx)` in `padBend.js` — pure. `base`/`out` are flat `[x0,y0,x1,y1,…]` arrays in texture-local px; `scale` maps local→world; `sampleSlope(wx, wy)` returns `{x,y}`. Writes `out[i] = base[i] + (slope(vertex) - slopeCenter) * bendPx` per axis. Returns `out`.
  - `createPadMesh(texture, cfg)` in `padMesh.js` → `{ container, mesh, buffer, base, out, glint: null, meniscus: null, droplets: null }`. `container` is a `Container` with `mesh.pivot` at texture center, plus a `.texture` property stashed so `createReflections` (`new Sprite(src.texture)`) and `updateReflections` (`src.scale.x`) keep working.
  - `updatePadMesh(pad, spec, field, cfg)` — samples the field, writes bent vertices, calls `buffer.update()`, sets `mesh.skew` from center slope for the tilt read.
  - `stepFlowerSpec(spec, dtSec, timeSec, cfg, field = null)` — with a field, `bobOffset = field.heightAt(x, y)` (the shared heave); without, legacy sine (backward compatible).
- Consumes: `createWaterField` (Task 1–3); `renderFlowerField` gets a variant for pads (below).

- [ ] **Step 1: Write the failing pure tests**

```js
// test/padBend.test.js
import { describe, it, expect } from 'vitest';
import { computeBentPositions } from '../src/scene/padBend.js';

describe('computeBentPositions', () => {
  const base = [0, 0, 100, 0, 0, 100, 100, 100]; // 4 corners, local px
  const mid = { x: 50, y: 50 };

  it('uniform slope produces zero bend (pure translation is excluded)', () => {
    const out = new Array(base.length);
    const slope = () => ({ x: 0.05, y: -0.02 });
    computeBentPositions(base, out, 500, 400, 1, slope(mid.x, mid.y), slope, 30);
    for (let i = 0; i < base.length; i++) expect(out[i]).toBeCloseTo(base[i], 6);
  });

  it('slope varying across the pad bends edges relative to the center', () => {
    const out = new Array(base.length);
    // slope grows with world x: right edge bends harder than left
    const slope = (wx) => ({ x: (wx - 500) * 0.001, y: 0 });
    computeBentPositions(base, out, 500, 400, 1, slope(500 + (mid.x - 50)), slope, 30);
    expect(out[0]).toBeLessThan(base[0]);     // left corner pulled -x
    expect(out[2]).toBeGreaterThan(base[2]);  // right corner pushed +x
    expect(out[1]).toBeCloseTo(base[1], 6);   // y untouched
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run test/padBend.test.js`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement `padBend.js`**

```js
// Pure vertex math for pads flexing over the water: each vertex is
// displaced by how much the local slope differs from the pad center's
// slope, so a uniform swell translates (handled elsewhere via heave)
// while a wavefront crossing the pad genuinely bends it.
export function computeBentPositions(base, out, worldX, worldY, scale, slopeCenter, sampleSlope, bendPx) {
  // center of the base grid in local coords
  let cx = 0;
  let cy = 0;
  const n = base.length / 2;
  for (let i = 0; i < base.length; i += 2) {
    cx += base[i];
    cy += base[i + 1];
  }
  cx /= n;
  cy /= n;
  for (let i = 0; i < base.length; i += 2) {
    const wx = worldX + (base[i] - cx) * scale;
    const wy = worldY + (base[i + 1] - cy) * scale;
    const s = sampleSlope(wx, wy);
    out[i] = base[i] + (s.x - slopeCenter.x) * bendPx;
    out[i + 1] = base[i + 1] + (s.y - slopeCenter.y) * bendPx;
  }
  return out;
}
```

Run: `npx vitest run test/padBend.test.js` → PASS.

- [ ] **Step 4: Add config + `padMesh.js` + flowerSpec field param**

In `src/config.js`, after `colonies`:

```js
  // Dynamic pads: mesh resolution, bend strength, and the tilt/skew read.
  pads: {
    mesh: { verticesX: 5, verticesY: 5 },
    bendPx: 220,        // vertex displacement per unit slope difference
    skewFactor: 1.1,    // center-slope -> mesh skew (fake 3D tilt)
    maxSkew: 0.14,
  },
```

Create `src/scene/padMesh.js`:

```js
import { Container, MeshPlane } from 'pixi.js';
import { computeBentPositions } from './padBend.js';

// A lily pad that genuinely flexes over the water: a MeshPlane whose
// vertices ride the shared field. The wrapper Container keeps the same
// outward contract as a Sprite (x/y/rotation/scale + .texture stashed for
// the reflection pass).
export function createPadMesh(texture, cfg) {
  const mesh = new MeshPlane({
    texture,
    verticesX: cfg.pads.mesh.verticesX,
    verticesY: cfg.pads.mesh.verticesY,
  });
  mesh.pivot.set(texture.width / 2, texture.height / 2);
  const container = new Container();
  container.addChild(mesh);
  container.texture = texture; // reflections clone this
  const buffer = mesh.geometry.getBuffer('aPosition');
  const base = Float32Array.from(buffer.data);
  const out = new Float32Array(base.length);
  return { container, mesh, buffer, base, out };
}

export function updatePadMesh(pad, spec, field, cfg) {
  const scale = pad.container.scale.x;
  const slopeCenter = field.slopeAt(spec.x, spec.y);
  computeBentPositions(
    pad.base, pad.out, spec.x, spec.y, scale, slopeCenter,
    (wx, wy) => field.slopeAt(wx, wy), cfg.pads.bendPx,
  );
  pad.buffer.data.set(pad.out);
  pad.buffer.update();
  const clampSkew = (v) => Math.max(-cfg.pads.maxSkew, Math.min(cfg.pads.maxSkew, v));
  pad.mesh.skew.set(clampSkew(slopeCenter.y * cfg.pads.skewFactor), clampSkew(slopeCenter.x * cfg.pads.skewFactor));
}
```

In `src/scene/flowerSpec.js`, change the `stepFlowerSpec` signature and bob line:

```js
export function stepFlowerSpec(spec, dtSec, timeSec, cfg, field = null) {
```

and replace the `spec.bobOffset = …` line with:

```js
  spec.bobOffset = field
    ? field.heightAt(spec.x, spec.y)
    : spec.bobAmp * Math.sin(2 * Math.PI * spec.bobFreq * timeSec + spec.bobPhase);
```

Append to `test/flowerSpec.test.js`:

```js
describe('stepFlowerSpec with a water field', () => {
  it('takes bobOffset from the field height instead of the sine', () => {
    const spec = createFlowerSpecs(1, { width: 500, height: 500 }, mulberry32(3), config)[0];
    const field = { heightAt: () => 4.25 };
    stepFlowerSpec(spec, 0.016, 1.0, config, field);
    expect(spec.bobOffset).toBe(4.25);
  });
});
```

Run: `npm test` → PASS.

- [ ] **Step 5: Wire meshes + field into main.js**

In `src/main.js`:

1. Imports: add `import { createWaterField } from './scene/waterField.js';` and `import { createPadMesh, updatePadMesh } from './scene/padMesh.js';`
2. After `const bounds = …`: `const waterField = createWaterField(config);`
3. Replace pad sprite creation: in `renderFlowerField` (flowers.js) add an optional `makePad` hook — change its signature to `renderFlowerField(specs, textures, layers, cfg, names = null, makePad = null)` and inside the loop, branch:

```js
    let sp;
    if (makePad && !spec.letter && spec.role === 'pad') {
      const padObj = makePad(tex);
      sp = padObj.container;
      sp.padMesh = padObj; // updater finds mesh data here
      padObj.mesh.tint = cfg.flowers.tintByDepth[spec.depth];
    } else {
      sp = new Sprite(tex);
      sp.anchor.set(0.5);
      sp.tint = cfg.flowers.tintByDepth[spec.depth];
    }
    const targetPx = (spec.sizePx || cfg.flowers.sizePx) * spec.scale;
    sp.scale.set(targetPx / Math.max(tex.width, tex.height));
    sp.alpha = cfg.flowers.alphaByDepth[spec.depth];
    layers[spec.depth].addChild(sp);
    sprites.push(sp);
```

   and call it from main.js as `renderFlowerField(flowerSpecs, textures, flowerLayers, config, names, (tex) => createPadMesh(tex, config))`.
   Note `Container` scale/x/y/rotation match the Sprite contract, `updateFlowerSprites` needs no change; reflections read `.texture` (stashed) and `.scale.x` (works).
4. In the ticker, right after `pond.step(dtSec)`:

```js
    waterField.update(dtSec);
    waterField.setRipples(ripples);
    const bulges = [];
    for (const f of fishes) {
      if (f.state.phase !== 'swim') continue;
      bulges.push({
        x: f.state.x,
        y: f.state.y,
        amp: config.waterField.fishBulge.ampPx,
        radius: config.waterField.fishBulge.radius,
      });
    }
    waterField.setBulges(bulges);
```

   (Order note: `ripples` is reassigned by `stepRipples` at the END of the ticker, so at this point it holds last frame's stepped list plus any just-spawned rings — exactly what we want.)
5. Change both `stepFlowerSpec(spec, dtSec, elapsed, config)` calls… (there is one) → `stepFlowerSpec(spec, dtSec, elapsed, config, waterField)`.
6. After `updateFlowerSprites(flowerSprites, flowerSpecs);` add:

```js
    for (let i = 0; i < flowerSprites.length; i++) {
      const pm = flowerSprites[i].padMesh;
      if (pm) updatePadMesh(pm, flowerSpecs[i], waterField, config);
    }
```

- [ ] **Step 6: Verify — tests + visual**

Run: `npm test` → PASS.
Dev server + screenshot; move the cursor across a colony and screenshot mid-ripple.
Expected: pads visibly flex and tilt as ripples pass; a koi swimming under a colony heaves the pads; flora bobs coherently with neighboring pads (same wave). Check link pads still hover/click (they're Sprites — untouched). Watch the console for zero warnings.

- [ ] **Step 7: Commit**

```bash
git add src/scene/padBend.js src/scene/padMesh.js src/scene/flowers.js src/scene/flowerSpec.js src/main.js src/config.js test/padBend.test.js test/flowerSpec.test.js
git commit -m "feat: pads ride the water field - mesh bending, shared heave, fish bulges"
```

---

### Task 7: Meniscus rings + specular glints on pads

**Files:**
- Modify: `src/scene/padMesh.js`, `src/config.js` (extend `pads`)

**Interfaces:**
- Produces: each pad's wrapper gains `meniscus` (dark soft ring Sprite under the mesh) and `glint` (additive radial highlight Sprite above it); `updatePadMesh` drives `glint.alpha` from the center slope vs. the light direction.
- Consumes: existing `cfg.shafts.angle` as the implied light direction.

- [ ] **Step 1: Add textures + layers in `padMesh.js`**

Add two canvas-texture helpers at module level (same pattern as `createShadowTexture` in `shadows.js`):

```js
import { Container, MeshPlane, Sprite, Texture } from 'pixi.js';

let meniscusTex = null;
function getMeniscusTexture() {
  if (meniscusTex) return meniscusTex;
  const size = 128;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  // soft dark ring: transparent center, dark band at the rim, fading out
  const g = ctx.createRadialGradient(size / 2, size / 2, size * 0.3, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(1,10,7,0)');
  g.addColorStop(0.78, 'rgba(1,10,7,0.55)');
  g.addColorStop(1, 'rgba(1,10,7,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  meniscusTex = Texture.from(c);
  return meniscusTex;
}

let glintTex = null;
function getGlintTexture() {
  if (glintTex) return glintTex;
  const size = 128;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(235,255,244,0.9)');
  g.addColorStop(0.45, 'rgba(235,255,244,0.25)');
  g.addColorStop(1, 'rgba(235,255,244,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  glintTex = Texture.from(c);
  return glintTex;
}
```

In `createPadMesh`, after adding the mesh:

```js
  const meniscus = new Sprite(getMeniscusTexture());
  meniscus.anchor.set(0.5);
  meniscus.width = texture.width * 1.12;
  meniscus.height = texture.height * 1.12;
  meniscus.alpha = cfg.pads.meniscusAlpha;
  container.addChildAt(meniscus, 0); // under the mesh

  const glint = new Sprite(getGlintTexture());
  glint.anchor.set(0.5);
  glint.blendMode = 'add';
  glint.width = texture.width * 0.7;
  glint.height = texture.height * 0.7;
  glint.alpha = 0;
  container.addChild(glint);
```

Return them: `return { container, mesh, buffer, base, out, meniscus, glint };`

In `updatePadMesh`, at the end (light direction from the shafts angle — light leans from upper area along `cfg.shafts.angle`):

```js
  // waxy leaf catches the light when it tilts toward the beam
  const lx = Math.sin(cfg.shafts.angle);
  const ly = -Math.cos(cfg.shafts.angle);
  const facing = slopeCenter.x * lx + slopeCenter.y * ly;
  const target = Math.max(0, facing) * cfg.pads.glintGain;
  pad.glint.alpha += (Math.min(cfg.pads.glintMax, target) - pad.glint.alpha) * 0.25;
  pad.glint.x = -slopeCenter.x * 900 * 0.05;
  pad.glint.y = -slopeCenter.y * 900 * 0.05;
```

- [ ] **Step 2: Extend config**

In the `pads` group add:

```js
    meniscusAlpha: 0.4,
    glintGain: 14,   // slope-facing-light -> glint alpha
    glintMax: 0.5,
```

- [ ] **Step 3: Verify — tests + visual**

Run: `npm test` → PASS (nothing pure changed).
Visual: screenshot at rest and mid-ripple. Expected: subtle dark grounding ring under each pad rim; pads sparkle in sequence as a ripple crosses a colony. If the meniscus reads as a "sticker outline," lower `meniscusAlpha` to ~0.25.

- [ ] **Step 4: Commit**

```bash
git add src/scene/padMesh.js src/config.js
git commit -m "feat: meniscus contact rings and tilt-driven specular glints on pads"
```

---

### Task 8: Droplets — lotus-effect beads on pads

**Files:**
- Create: `src/scene/dropletSpec.js` (pure), `test/dropletSpec.test.js`
- Modify: `src/scene/padMesh.js` (droplet sprites), `src/main.js` (step + wash-over spawns), `src/config.js` (add `droplets` group)

**Interfaces:**
- Produces (pure, all pad-local coordinates, px):
  - `spawnDroplet(rng, padRadius, cfg)` → `{ x, y, r, vx, vy }` at a random spot within `0.6 * padRadius`.
  - `stepDroplets(droplets, slope, padRadius, dtSec, cfg)` → mutates in place; returns array of roll-off events `[{ x, y, r }]`. Physics: `v += slope * cfg.droplets.slideAccel * dt` (beads slide downhill), damped by `cfg.droplets.friction`; merge two beads when centers closer than `r1 + r2` (survivor radius `cbrt(r1³ + r2³)`, capped at `cfg.droplets.maxR`); a bead whose distance from pad center exceeds `padRadius * cfg.droplets.edgeFactor` rolls off (removed + event).
- Consumes: pad center slope from `updatePadMesh`'s `slopeCenter` (main.js threads it through).

- [ ] **Step 1: Write the failing tests**

```js
// test/dropletSpec.test.js
import { describe, it, expect } from 'vitest';
import { spawnDroplet, stepDroplets } from '../src/scene/dropletSpec.js';
import { mulberry32 } from '../src/util/rng.js';
import { config } from '../src/config.js';

describe('droplets', () => {
  it('spawns inside the inner pad disc', () => {
    const rng = mulberry32(3);
    for (let i = 0; i < 20; i++) {
      const d = spawnDroplet(rng, 80, config);
      expect(Math.hypot(d.x, d.y)).toBeLessThanOrEqual(80 * 0.6 + 1e-9);
      expect(d.r).toBeGreaterThan(0);
    }
  });

  it('slides downhill under a constant slope', () => {
    const d = { x: 0, y: 0, r: 3, vx: 0, vy: 0 };
    const drops = [d];
    for (let i = 0; i < 30; i++) stepDroplets(drops, { x: 0.05, y: 0 }, 200, 1 / 60, config);
    expect(d.x).toBeGreaterThan(0.5);
    expect(Math.abs(d.y)).toBeLessThan(0.01);
  });

  it('merges touching droplets conserving volume', () => {
    const drops = [
      { x: 0, y: 0, r: 3, vx: 0, vy: 0 },
      { x: 4, y: 0, r: 3, vx: 0, vy: 0 },
    ];
    stepDroplets(drops, { x: 0, y: 0 }, 200, 1 / 60, config);
    expect(drops).toHaveLength(1);
    expect(drops[0].r).toBeCloseTo(Math.cbrt(27 + 27), 5);
  });

  it('rolls off the rim and reports the event', () => {
    const drops = [{ x: 78, y: 0, r: 3, vx: 40, vy: 0 }];
    const events = [];
    for (let i = 0; i < 60 && drops.length; i++) {
      events.push(...stepDroplets(drops, { x: 0.06, y: 0 }, 80, 1 / 60, config));
    }
    expect(drops).toHaveLength(0);
    expect(events).toHaveLength(1);
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run test/dropletSpec.test.js`
Expected: FAIL — module not found.

- [ ] **Step 3: Config + implementation**

In `src/config.js`, after `pads`:

```js
  // Lotus-effect droplets: water beads that jiggle on the pads, slide
  // downhill when a pad tilts, merge, and roll off the rim.
  droplets: {
    maxPerPad: 3,
    rMin: 2.2,
    rMax: 4.5,
    maxR: 7,
    slideAccel: 2600, // slope -> acceleration (px/s^2 per unit slope)
    friction: 3.2,    // per-second velocity damping
    edgeFactor: 0.92, // roll-off boundary as a fraction of pad radius
    washChance: 0.5,  // chance a wash-over event spawns a bead
  },
```

Create `src/scene/dropletSpec.js`:

```js
// Water beads on a superhydrophobic pad. Pure math, pad-local px coords.
export function spawnDroplet(rng, padRadius, cfg) {
  const a = rng() * Math.PI * 2;
  const d = Math.sqrt(rng()) * padRadius * 0.6;
  const r = cfg.droplets.rMin + rng() * (cfg.droplets.rMax - cfg.droplets.rMin);
  return { x: Math.cos(a) * d, y: Math.sin(a) * d, r, vx: 0, vy: 0 };
}

export function stepDroplets(droplets, slope, padRadius, dtSec, cfg) {
  const events = [];
  const damp = Math.min(1, cfg.droplets.friction * dtSec);
  for (const d of droplets) {
    d.vx += slope.x * cfg.droplets.slideAccel * dtSec;
    d.vy += slope.y * cfg.droplets.slideAccel * dtSec;
    d.vx -= d.vx * damp;
    d.vy -= d.vy * damp;
    d.x += d.vx * dtSec;
    d.y += d.vy * dtSec;
  }
  // merge touching pairs (larger absorbs smaller, volume conserved)
  for (let i = droplets.length - 1; i >= 0; i--) {
    for (let j = i - 1; j >= 0; j--) {
      const a = droplets[i];
      const b = droplets[j];
      if (Math.hypot(a.x - b.x, a.y - b.y) < a.r + b.r) {
        b.r = Math.min(cfg.droplets.maxR, Math.cbrt(a.r ** 3 + b.r ** 3));
        droplets.splice(i, 1);
        break;
      }
    }
  }
  // roll off the rim
  for (let i = droplets.length - 1; i >= 0; i--) {
    const d = droplets[i];
    if (Math.hypot(d.x, d.y) > padRadius * cfg.droplets.edgeFactor) {
      events.push({ x: d.x, y: d.y, r: d.r });
      droplets.splice(i, 1);
    }
  }
  return events;
}
```

Run: `npx vitest run test/dropletSpec.test.js` → PASS.

- [ ] **Step 4: Render + wire**

In `padMesh.js`: add a droplet texture helper (small white bead — bright dot offset to the upper-left like a lens highlight):

```js
let dropTex = null;
function getDropletTexture() {
  if (dropTex) return dropTex;
  const size = 32;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(size * 0.38, size * 0.38, 1, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(255,255,255,0.95)');
  g.addColorStop(0.3, 'rgba(220,245,235,0.5)');
  g.addColorStop(1, 'rgba(200,235,225,0.08)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, size / 2 - 1, 0, Math.PI * 2);
  ctx.fill();
  dropTex = Texture.from(c);
  return dropTex;
}
```

In `createPadMesh`, add a droplet layer + state (needs `rng` and `spec.radius`, so accept them: change signature to `createPadMesh(texture, cfg, rng, padRadiusPx)`):

```js
  const dropletLayer = new Container();
  container.addChild(dropletLayer);
  const droplets = [];
  const startCount = Math.floor(rng() * (cfg.droplets.maxPerPad + 1));
  // pad-local radius in TEXTURE px (the layer lives inside the scaled container)
  const localR = Math.min(texture.width, texture.height) / 2;
  for (let i = 0; i < startCount; i++) droplets.push(spawnDroplet(rng, localR, cfg));
  const dropletSprites = [];
```

and return `{ …, dropletLayer, droplets, dropletSprites, localR, rng }`.

Add an exported per-frame updater in `padMesh.js`:

```js
export function updatePadDroplets(pad, slopeCenter, dtSec, cfg) {
  stepDroplets(pad.droplets, slopeCenter, pad.localR, dtSec, cfg);
  // sync sprite pool to droplet list
  while (pad.dropletSprites.length < pad.droplets.length) {
    const sp = new Sprite(getDropletTexture());
    sp.anchor.set(0.5);
    pad.dropletLayer.addChild(sp);
    pad.dropletSprites.push(sp);
  }
  while (pad.dropletSprites.length > pad.droplets.length) {
    pad.dropletSprites.pop().destroy();
  }
  for (let i = 0; i < pad.droplets.length; i++) {
    const d = pad.droplets[i];
    const sp = pad.dropletSprites[i];
    sp.x = d.x;
    sp.y = d.y;
    sp.width = sp.height = d.r * 2;
  }
  // wash-over: a strong local disturbance beads new water on the pad
  if (Math.abs(slopeCenter.x) + Math.abs(slopeCenter.y) > 0.045
      && pad.droplets.length < cfg.droplets.maxPerPad
      && pad.rng() < cfg.droplets.washChance * dtSec * 10) {
    pad.droplets.push(spawnDroplet(pad.rng, pad.localR, cfg));
  }
}
```

(import `spawnDroplet, stepDroplets` from `./dropletSpec.js` at the top). In `updatePadMesh`, call `updatePadDroplets(pad, slopeCenter, dtSec, cfg)` — add `dtSec` as a parameter: `updatePadMesh(pad, spec, field, cfg, dtSec)`; update the main.js call site accordingly. In main.js, pass a per-pad rng into `createPadMesh` — reuse the spawn rng: hoist `const padRng = mulberry32(41);` near the other seeds and call `createPadMesh(tex, config, padRng)` (drop the unused `padRadiusPx` — `localR` is derived from the texture).

- [ ] **Step 5: Verify — tests + visual**

Run: `npm test` → PASS.
Visual: zoom a colony screenshot. Expected: 0–3 glassy beads per pad, jiggling; drag the cursor to tilt pads — beads slide and occasionally vanish off the rim. If beads look too big/small relative to pads, tune `rMin/rMax` (remember they render inside the scaled container, so they scale with the pad).

- [ ] **Step 6: Commit**

```bash
git add src/scene/dropletSpec.js src/scene/padMesh.js src/main.js src/config.js test/dropletSpec.test.js
git commit -m "feat: lotus-effect droplets - beads that jiggle, slide, merge and roll off"
```

---

### Task 9: Koi pectoral fins

**Files:**
- Modify: `src/scene/fish.js` (`createFish`, `updateFish`), `src/config.js` (extend `fish`)

**Interfaces:**
- Produces: `createFish` returns `{ container, body, tail, finL, finR }`; fins are procedurally drawn (Graphics → texture) teardrop shapes, tinted like the body, anchored at the shoulder, swaying out of phase with the tail in `updateFish`.
- Consumes: nothing new.

- [ ] **Step 1: Implement fins**

In `src/scene/fish.js` add at module level:

```js
import { Assets, Container, Graphics, Sprite } from 'pixi.js';

let finTexCache = null;
function getFinTexture(renderer) {
  if (finTexCache) return finTexCache;
  const g = new Graphics();
  // translucent teardrop: narrow at the shoulder, rounded at the tip
  g.moveTo(0, 0)
    .bezierCurveTo(26, 6, 34, 30, 18, 46)
    .bezierCurveTo(8, 38, 0, 18, 0, 0)
    .fill({ color: 0xffffff, alpha: 0.62 });
  finTexCache = renderer.generateTexture({ target: g, antialias: true });
  g.destroy();
  return finTexCache;
}
```

`createFish` needs the renderer — change signature to `createFish(textures, cfg, sizeScale = 1, renderer)` and update BOTH call sites in `main.js` (`createFish(fishTextures[d.variant], config, d.sizeScale, app.renderer)` — surface and deep loops). Inside, after the tail is added:

```js
  const finTex = getFinTexture(renderer);
  const finL = new Sprite(finTex);
  const finR = new Sprite(finTex);
  finR.scale.x = -1; // mirror
  for (const fin of [finL, finR]) {
    fin.anchor.set(0.1, 0.08);
    fin.alpha = cfg.fish.finAlpha;
  }
  const shoulderY = -bodyLen * scale * 0.16;
  const shoulderX = bodyLen * scale * 0.19;
  finL.x = -shoulderX; finL.y = shoulderY;
  finR.x = shoulderX; finR.y = shoulderY;
  finL.scale.set(scale * cfg.fish.finScale, scale * cfg.fish.finScale);
  finR.scale.set(-scale * cfg.fish.finScale, scale * cfg.fish.finScale);
  container.addChildAt(finL, container.getChildIndex(tail));
  container.addChildAt(finR, container.getChildIndex(tail));
```

Return `{ container, body, tail, finL, finR }`. In `updateFish`, after the body rotation line:

```js
  // pectoral fins stroke out of phase with the tail, wider when cruising slow
  const finBeat = Math.sin(state.wagPhase * 0.9 + Math.PI / 2);
  const spread = cfg.fish.finBase + (1 - state.speed / cfg.fish.speedMax) * cfg.fish.finSpread;
  fish.finL.rotation = spread + finBeat * cfg.fish.finAmp;
  fish.finR.rotation = -spread - finBeat * cfg.fish.finAmp;
```

Config additions in the `fish` group: `finAlpha: 0.55, finScale: 0.5, finAmp: 0.3, finBase: 0.5, finSpread: 0.5,` (deepFish inherits via the existing merge).

- [ ] **Step 2: Verify — tests + visual**

Run: `npm test` → PASS (fish.js has no unit tests; fishSpec untouched).
Visual: screenshot a koi mid-cruise. Expected: two translucent fins beating gently out of phase with the tail, mirrored, tinted with the container. Tune `finScale`/anchor offsets by eye against `fish-*.png` reference screenshots in the repo root.

- [ ] **Step 3: Commit**

```bash
git add src/scene/fish.js src/main.js src/config.js
git commit -m "feat: procedural pectoral fins on every koi"
```

---

### Task 10: Koi feed events — rise, gulp, ripple rings, sink

**Files:**
- Create: `src/scene/feedSpec.js` (pure), `test/feedSpec.test.js`
- Modify: `src/main.js` (controller wiring), `src/scene/fish.js` (rise visual), `src/config.js` (add `feed` group)

**Interfaces:**
- Produces (pure): `createFeedState()` → `{ phase: 'wait', timer, t: 0, targetX: 0, targetY: 0 }`; `stepFeed(feed, fishState, bounds, dtSec, cfg, rand)` → returns `{ ripples: [{x, y}], bulgeBoost }` per frame. Phases: `wait` (timer counts down; transitions only while `fishState.phase === 'swim'`) → `approach` (steers `fishState.heading` toward target, slows to `cfg.feed.approachSpeed`) → `rise` (`t` 0→1 over `riseSec`) → `gulp` (emits `cfg.feed.rings` ripples spaced `ringGapSec`, `bulgeBoost` = `cfg.feed.bulgeBoost`) → `sink` (`t` 1→0) → back to `wait` with a fresh timer.
  - `feedVisual(feed)` → `{ scaleBoost, alphaBoost }` — 0 when idle, peaking at full rise (used by `updateFish`).
- Consumes: fish state objects (mutated in place, same as `stepFish`); target picked inside the koi corridor: `y = bounds.height * (cfg.colonies.corridorY + rand() * cfg.colonies.corridorH)`, `x = bounds.width * (0.2 + rand() * 0.6)`.

- [ ] **Step 1: Write the failing tests**

```js
// test/feedSpec.test.js
import { describe, it, expect } from 'vitest';
import { createFeedState, stepFeed, feedVisual } from '../src/scene/feedSpec.js';
import { createFishState, spawnFish } from '../src/scene/fishSpec.js';
import { mulberry32 } from '../src/util/rng.js';
import { config } from '../src/config.js';

const bounds = { width: 1200, height: 800 };

function swimmingFish(rand) {
  const s = createFishState();
  spawnFish(s, bounds, config, rand);
  s.x = 600; s.y = 400;
  return s;
}

describe('feed events', () => {
  it('waits, then approaches a target inside the corridor', () => {
    const rand = mulberry32(7);
    const fish = swimmingFish(rand);
    const feed = createFeedState();
    feed.timer = 0.01;
    stepFeed(feed, fish, bounds, 0.02, config, rand);
    expect(feed.phase).toBe('approach');
    expect(feed.targetY).toBeGreaterThanOrEqual(bounds.height * config.colonies.corridorY);
    expect(feed.targetY).toBeLessThanOrEqual(bounds.height * (config.colonies.corridorY + config.colonies.corridorH));
  });

  it('rises at the target, gulps with ripple rings, then sinks back to wait', () => {
    const rand = mulberry32(11);
    const fish = swimmingFish(rand);
    const feed = createFeedState();
    feed.phase = 'approach';
    feed.targetX = fish.x; feed.targetY = fish.y; // already there
    let ringCount = 0;
    let sawRise = false;
    for (let i = 0; i < 2000 && !(feed.phase === 'wait' && i > 5); i++) {
      const out = stepFeed(feed, fish, bounds, 1 / 60, config, rand);
      ringCount += out.ripples.length;
      if (feed.phase === 'rise') sawRise = true;
    }
    expect(sawRise).toBe(true);
    expect(ringCount).toBe(config.feed.rings);
    expect(feed.phase).toBe('wait');
    expect(feed.timer).toBeGreaterThan(0);
  });

  it('feedVisual peaks during the gulp and is zero while waiting', () => {
    const feed = createFeedState();
    expect(feedVisual(feed).scaleBoost).toBe(0);
    feed.phase = 'gulp'; feed.t = 1;
    expect(feedVisual(feed).scaleBoost).toBeGreaterThan(0);
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run test/feedSpec.test.js`
Expected: FAIL — module not found (and `config.feed` undefined).

- [ ] **Step 3: Config + implementation**

In `src/config.js` after `deepFish`:

```js
  // Surface feeding: every so often a koi drifts to open water, rises,
  // gulps at the surface (rings of ripples), and sinks back down.
  feed: {
    intervalMin: 20,
    intervalMax: 45,
    approachSpeed: 60,
    arriveDist: 46,
    riseSec: 1.1,
    gulpSec: 1.2,
    sinkSec: 1.4,
    rings: 4,
    ringGapSec: 0.28,
    bulgeBoost: 2.2,   // fish bulge amp multiplier while gulping
    scaleBoost: 0.1,   // sprite scale-up at full rise
    approachTimeout: 9,
  },
```

Create `src/scene/feedSpec.js`:

```js
// Koi surface feeding: a small state machine layered over the swim phase.
// Pure — mutates the fish's heading/speed targets, returns ripple requests.
const lerp = (a, b, t) => a + (b - a) * t;

export function createFeedState() {
  return { phase: 'wait', timer: 10, t: 0, targetX: 0, targetY: 0, ringTimer: 0, ringsLeft: 0, elapsed: 0 };
}

export function stepFeed(feed, fish, bounds, dtSec, cfg, rand) {
  const out = { ripples: [], bulgeBoost: 1 };
  if (feed.phase === 'wait') {
    feed.timer -= dtSec;
    if (feed.timer <= 0 && fish.phase === 'swim' && fish.entered) {
      feed.targetX = bounds.width * (0.2 + rand() * 0.6);
      feed.targetY = bounds.height * (cfg.colonies.corridorY + rand() * cfg.colonies.corridorH);
      feed.phase = 'approach';
      feed.elapsed = 0;
    }
    return out;
  }
  if (fish.phase !== 'swim') { // fish left mid-event: abort cleanly
    feed.phase = 'wait';
    feed.timer = lerp(cfg.feed.intervalMin, cfg.feed.intervalMax, rand());
    feed.t = 0;
    return out;
  }
  if (feed.phase === 'approach') {
    feed.elapsed += dtSec;
    const dx = feed.targetX - fish.x;
    const dy = feed.targetY - fish.y;
    const dist = Math.hypot(dx, dy);
    fish.speedTarget = cfg.feed.approachSpeed;
    fish.timer = Math.max(fish.timer, 4); // don't wander off to exit mid-approach
    const desired = Math.atan2(dy, dx);
    let diff = desired - fish.heading;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    fish.heading += Math.max(-1.4, Math.min(1.4, diff * 3)) * dtSec;
    if (dist < cfg.feed.arriveDist) {
      feed.phase = 'rise';
      feed.t = 0;
    } else if (feed.elapsed > cfg.feed.approachTimeout) {
      feed.phase = 'wait';
      feed.timer = lerp(cfg.feed.intervalMin, cfg.feed.intervalMax, rand());
    }
  } else if (feed.phase === 'rise') {
    fish.speedTarget = 12; // hovering
    feed.t = Math.min(1, feed.t + dtSec / cfg.feed.riseSec);
    if (feed.t >= 1) {
      feed.phase = 'gulp';
      feed.ringsLeft = cfg.feed.rings;
      feed.ringTimer = 0;
      feed.elapsed = 0;
    }
  } else if (feed.phase === 'gulp') {
    out.bulgeBoost = cfg.feed.bulgeBoost;
    feed.elapsed += dtSec;
    feed.ringTimer -= dtSec;
    if (feed.ringsLeft > 0 && feed.ringTimer <= 0) {
      out.ripples.push({ x: fish.x, y: fish.y });
      feed.ringsLeft -= 1;
      feed.ringTimer = cfg.feed.ringGapSec;
    }
    if (feed.elapsed >= cfg.feed.gulpSec && feed.ringsLeft <= 0) feed.phase = 'sink';
  } else if (feed.phase === 'sink') {
    feed.t = Math.max(0, feed.t - dtSec / cfg.feed.sinkSec);
    if (feed.t <= 0) {
      feed.phase = 'wait';
      feed.timer = lerp(cfg.feed.intervalMin, cfg.feed.intervalMax, rand());
      fish.speedTarget = lerp(cfg.fish.speedMin, cfg.fish.speedMax, rand());
    }
  }
  return out;
}

// visual boost for the sprite: 0 idle, 1 at full rise/gulp
export function feedVisual(feed) {
  const up = feed.phase === 'rise' || feed.phase === 'gulp' || feed.phase === 'sink' ? feed.t : 0;
  return { scaleBoost: up, alphaBoost: up };
}
```

Run: `npx vitest run test/feedSpec.test.js` → PASS. Also `npm test` (fishSpec tests must stay green — `stepFeed` only writes fields `stepFish` already owns: `heading`, `speedTarget`, `timer`).

- [ ] **Step 4: Wire into main.js + rise visual**

In `main.js`:

1. Import: `import { createFeedState, stepFeed, feedVisual } from './scene/feedSpec.js';`
2. In the surface-fish creation loop add `feed: createFeedState()` to the pushed object; stagger initial waits: `feed.timer = 14 + defs.indexOf(d) * 9;` (set right after `createFeedState()`).
3. In the ticker's fish loop, before `stepFish(...)`:

```js
      const feedOut = stepFeed(f.feed, f.state, bounds, dtSec, config, f.rand);
      for (const r of feedOut.ripples) ripples.push(spawnRipple(r.x, r.y, config));
```

4. In the bulge-collection block (Task 6), scale the amp: `amp: config.waterField.fishBulge.ampPx * (f.feed && (f.feed.phase === 'gulp') ? config.feed.bulgeBoost : 1),`
5. After `updateFish(f.sprites, f.state, config);` add the rise visual:

```js
      const vis = feedVisual(f.feed);
      const boost = 1 + vis.scaleBoost * config.feed.scaleBoost;
      f.sprites.container.scale.set(boost);
      f.sprites.container.alpha = config.fish.alpha * (1 + vis.alphaBoost * 0.05);
```

(Container scale is 1 by default — the fish's own size lives on body/tail sprites, so a container-level boost is safe.)

- [ ] **Step 5: Verify — tests + visual**

Run: `npm test` → PASS.
Visual: on the dev server, wait ~20–30 s (or temporarily set `feed.intervalMin/Max` low) and watch: a koi slows, drifts to open water, swells slightly, four rings bloom around its nose (pads nearby heave from the boosted bulge), then it settles back. Screenshot the gulp moment.

- [ ] **Step 6: Commit**

```bash
git add src/scene/feedSpec.js src/main.js src/config.js test/feedSpec.test.js
git commit -m "feat: koi surface feeding - approach, rise, gulp rings, sink"
```

---

### Task 11: Caustic occlusion — shadow pools under the colonies

**Files:**
- Modify: `src/scene/pondWater.js` (shader + occlusion texture uniform), `src/main.js` (occluder pass), `src/config.js` (extend `pond`)

**Interfaces:**
- Produces: `createPondWater(app, cfg)` return gains `setOcclusion(textureSource)`; fragment shader samples `uOcclusion` (white soft blobs where pads sit) and multiplies the caustic + shallow terms down by `uOccStrength`.
- Consumes: a RenderTexture that main.js redraws each frame from an occluder container (one soft radial sprite per ambient pad spec, reusing `createShadowTexture` from `shadows.js`).

- [ ] **Step 1: Shader changes in `pondWater.js`**

Add to the fragment shader declarations:

```glsl
uniform sampler2D uOcclusion;
uniform float uOccStrength;
```

Replace the caustic addition line:

```glsl
  float occ = texture2D(uOcclusion, vUV).r * uOccStrength;
  col += uCausticColor * caustic * uCausticIntensity * (0.35 + 0.65 * (1.0 - depth)) * (1.0 - occ);
```

and after the ray line, darken the water slightly under cover:

```glsl
  col *= 1.0 - occ * 0.10;
```

In `createPondWater`, add to `resources` (sibling of `pondUniforms`): `uOcclusion: Texture.WHITE.source` initially — import `Texture` from pixi. Add `uOccStrength: { value: cfg.pond.occlusionStrength, type: 'f32' }` inside `pondUniforms`. Wait — a white default texture would darken everything at strength 1; `occlusionStrength` scales it, and main.js swaps in the real map immediately, but for the reduced-motion path the swap must happen at startup too (it does — see wiring below, which renders the occluder pass once before the ticker gate). Return object gains:

```js
    setOcclusion(source) {
      mesh.shader.resources.uOcclusion = source;
    },
```

Config: add `occlusionStrength: 0.75,` to the `pond` group.

- [ ] **Step 2: Occluder pass in `main.js`**

After the shadows are created:

```js
// caustic occlusion: pad silhouettes rendered small + soft, sampled by the
// pond shader so the light dapple dies under the colonies
import { createShadowTexture } from './scene/shadows.js'; // (add to existing import line)

const OCC_SCALE = 4;
const occRT = RenderTexture.create({
  width: Math.ceil(app.screen.width / OCC_SCALE),
  height: Math.ceil(app.screen.height / OCC_SCALE),
});
const occContainer = new Container();
const occMatrix = new Matrix(1 / OCC_SCALE, 0, 0, 1 / OCC_SCALE, 0, 0);
const occSprites = [];
{
  const tex = createShadowTexture(); // soft radial blob; tint it white
  for (const spec of flowerSpecs) {
    const sp = new Sprite(tex);
    sp.anchor.set(0.5);
    sp.tint = 0xffffff;
    sp.alpha = spec.letter || spec.role === 'flora' ? 0.35 : 0.8;
    occContainer.addChild(sp);
    occSprites.push(sp);
  }
}
function renderOcclusion() {
  for (let i = 0; i < occSprites.length; i++) {
    const spec = flowerSpecs[i];
    const sp = occSprites[i];
    sp.x = spec.x;
    sp.y = spec.y;
    sp.width = sp.height = spec.radius * 2.6;
  }
  app.renderer.render({ container: occContainer, target: occRT, transform: occMatrix, clear: true });
}
renderOcclusion(); // static scene (reduced motion) gets correct pools too
pond.setOcclusion(occRT.source);
```

(`createShadowTexture` draws BLACK blobs — the shader reads `.r`, which is 0 for black. Tint doesn't recolor a black pixel. Fix: in `shadows.js`, change `createShadowTexture()` to accept a color: `createShadowTexture(rgb = '0,0,0')` and use `rgba(${rgb},…)` in the three stops; occluder pass calls `createShadowTexture('255,255,255')`. `createShadows` and `fish.js` call it with no args — unchanged behavior.)

In the ticker, after the pad-mesh update loop, call `renderOcclusion()`.

- [ ] **Step 3: Verify — tests + visual**

Run: `npm test` → PASS.
Visual: screenshot the corridor vs. under a colony. Expected: bright dappled caustics in open water, visibly subdued pools under each colony that move with the pads. If the pond looks globally darker, `uOcclusion` default isn't being replaced — check `setOcclusion` ran before first render. Tune `occlusionStrength` 0.6–0.9.

- [ ] **Step 4: Commit**

```bash
git add src/scene/pondWater.js src/scene/shadows.js src/main.js src/config.js
git commit -m "feat: caustic occlusion - light dies under the pad colonies"
```

---

### Task 12: Surface glints — sparkle on ripple crests

**Files:**
- Create: `src/scene/surfaceGlints.js`
- Modify: `src/main.js` (wiring), `src/input/ripples.js` (per-ripple seed), `src/config.js` (add `glints` group)
- Test: `test/ripples.test.js` (append one test)

**Interfaces:**
- Produces: `createSurfaceGlints(app, cfg)` → `{ sprite, draw(ripples, gusts, elapsed, cfg) }` — a half-res canvas redrawn per frame (same pattern as `cursorDisplacement.js`), additive-blended sprite added to `world` above the flower layers. For each ripple: 4–7 short bright dashes at the crest radius at seeded-stable angles, alpha = `rippleAlpha * glints.gain`, biased toward the light side (`cfg.shafts.angle`). For each gust: a faint elongated streak along the front line.
- Consumes: `spawnRipple` gains a stable `seed` field: `{ x, y, age: 0, life, seed }` where seed increments a module counter — existing consumers unaffected.

- [ ] **Step 1: Failing test for ripple seeds**

Append to `test/ripples.test.js`:

```js
describe('ripple seeds', () => {
  it('every spawned ripple carries a distinct stable seed', () => {
    const a = spawnRipple(1, 2, config);
    const b = spawnRipple(3, 4, config);
    expect(typeof a.seed).toBe('number');
    expect(a.seed).not.toBe(b.seed);
    // stepping preserves the seed
    const stepped = stepRipples([a], 0.1, config)[0];
    expect(stepped.seed).toBe(a.seed);
  });
});
```

Run: `npx vitest run test/ripples.test.js` → FAIL (`seed` undefined). Implement in `ripples.js`:

```js
let seedCounter = 1;
export function spawnRipple(x, y, cfg) {
  return { x, y, age: 0, life: cfg.ripples.ring.life, seed: seedCounter++ };
}
```

(`stepRipples` spreads `{ ...r, age }` — seed carries automatically.) Run again → PASS.

- [ ] **Step 2: Implement `surfaceGlints.js`**

```js
import { Sprite, Texture } from 'pixi.js';
import { rippleRadius, rippleAlpha } from '../input/ripples.js';
import { mulberry32 } from '../util/rng.js';

// Sparkle where wave crests catch the light: short bright dashes riding
// each ripple ring, plus a soft streak along any gust front. Drawn on a
// half-res canvas every frame (same recipe as cursorDisplacement).
export function createSurfaceGlints(app, cfg) {
  const s = 2;
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.ceil(app.screen.width / s));
  canvas.height = Math.max(1, Math.ceil(app.screen.height / s));
  const ctx = canvas.getContext('2d');
  const texture = Texture.from(canvas);
  const sprite = new Sprite(texture);
  sprite.width = app.screen.width;
  sprite.height = app.screen.height;
  sprite.blendMode = 'add';
  sprite.alpha = cfg.glints.alpha;

  function draw(ripples, gusts, elapsed, cfg2) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = cfg2.glints.color;
    ctx.lineCap = 'round';
    const lightA = cfg2.shafts.angle - Math.PI / 2; // light side of each ring
    for (const r of ripples) {
      const rad = rippleRadius(r, cfg2) / s;
      const a = rippleAlpha(r, cfg2);
      if (a <= 0.05 || rad < 4) continue;
      const rng = mulberry32(r.seed);
      const n = 4 + Math.floor(rng() * 4);
      for (let i = 0; i < n; i++) {
        const ang = lightA + (rng() - 0.5) * 2.4;
        const dashLen = (4 + rng() * 9) / s;
        ctx.globalAlpha = a * cfg2.glints.gain * (0.5 + rng() * 0.5);
        ctx.lineWidth = (1.2 + rng() * 1.4) / s;
        const cx = r.x / s + Math.cos(ang) * rad;
        const cy = r.y / s + Math.sin(ang) * rad;
        const tx = -Math.sin(ang);
        const ty = Math.cos(ang);
        ctx.beginPath();
        ctx.moveTo(cx - tx * dashLen, cy - ty * dashLen);
        ctx.lineTo(cx + tx * dashLen, cy + ty * dashLen);
        ctx.stroke();
      }
    }
    // gust shimmer: a broad faint band along each front
    for (const g of gusts) {
      const dist = cfg2.gusts.speed * g.age;
      const fx = g.originX / s + g.dirX * dist / s;
      const fy = g.originY / s + g.dirY * dist / s;
      const fade = Math.sin(Math.min(1, g.age / cfg2.gusts.life) * Math.PI);
      ctx.globalAlpha = 0.10 * fade;
      ctx.lineWidth = cfg2.gusts.width / s;
      ctx.beginPath();
      const px = -g.dirY;
      const py = g.dirX;
      const L = Math.max(canvas.width, canvas.height) * 2;
      ctx.moveTo(fx - px * L, fy - py * L);
      ctx.lineTo(fx + px * L, fy + py * L);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    texture.source.update();
  }
  return { sprite, draw };
}
```

Config, after `gusts`:

```js
  // Crest sparkle: bright dashes riding ripple rings on the light side.
  glints: { alpha: 0.5, gain: 0.55, color: 'rgb(225,255,240)' },
```

- [ ] **Step 3: Wire in `main.js`**

```js
import { createSurfaceGlints } from './scene/surfaceGlints.js';
// after flowerLayers are added to world:
const glints = createSurfaceGlints(app, config);
world.addChild(glints.sprite);
```

(Add AFTER the flower layers so the sparkle sits on the surface, over pads.) In the ticker, next to `drawCursorDisplacement(...)`: `glints.draw(ripples, waterField.gusts, elapsed, config);`

- [ ] **Step 4: Verify — tests + visual**

Run: `npm test` → PASS.
Visual: drag the cursor; screenshot. Expected: tiny bright dashes twinkling along each expanding ring, biased to one side, dying with the ring. Should read as sparkle, not confetti — tune `glints.gain` down if loud.

- [ ] **Step 5: Commit**

```bash
git add src/scene/surfaceGlints.js src/input/ripples.js src/main.js src/config.js test/ripples.test.js
git commit -m "feat: surface glints - crest sparkle on ripples and gust shimmer"
```

---

### Task 13: Entrance choreography

**Files:**
- Create: `src/scene/entranceSpec.js` (pure), `test/entranceSpec.test.js`
- Modify: `src/main.js` (wiring), `src/config.js` (add `entrance` group)

**Interfaces:**
- Produces (pure): `entrancePhases(t, cfg)` → `{ cover, rays, name, done }` — `cover` 1→0 (black overlay alpha), `rays` 0→1 (shafts/caustics ramp), `name` 0→1 (glass alpha), `done` boolean (t past total). `padReveal(t, index, total, cfg)` → 0→1 per-pad staggered smoothstep (alpha & scale factor), stagger ordered by index.
- Consumes: applied in main.js only when `motionOn`; reduced-motion renders the finished scene (all values at their end state) because the wiring only runs inside the ticker.

- [ ] **Step 1: Write the failing tests**

```js
// test/entranceSpec.test.js
import { describe, it, expect } from 'vitest';
import { entrancePhases, padReveal } from '../src/scene/entranceSpec.js';
import { config } from '../src/config.js';

describe('entrance', () => {
  it('starts dark and nameless, ends bright and done', () => {
    const start = entrancePhases(0, config);
    expect(start.cover).toBe(1);
    expect(start.name).toBe(0);
    const end = entrancePhases(config.entrance.duration + 0.01, config);
    expect(end.cover).toBe(0);
    expect(end.rays).toBe(1);
    expect(end.name).toBe(1);
    expect(end.done).toBe(true);
  });

  it('phases are monotonic within the timeline', () => {
    let prev = entrancePhases(0, config);
    for (let t = 0.1; t <= config.entrance.duration; t += 0.1) {
      const p = entrancePhases(t, config);
      expect(p.cover).toBeLessThanOrEqual(prev.cover + 1e-9);
      expect(p.rays).toBeGreaterThanOrEqual(prev.rays - 1e-9);
      expect(p.name).toBeGreaterThanOrEqual(prev.name - 1e-9);
      prev = p;
    }
  });

  it('pads reveal staggered: later indices lag, everyone finishes', () => {
    const mid = config.entrance.duration * 0.6;
    expect(padReveal(mid, 0, 40, config)).toBeGreaterThan(padReveal(mid, 39, 40, config));
    expect(padReveal(config.entrance.duration, 39, 40, config)).toBe(1);
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run test/entranceSpec.test.js`
Expected: FAIL — module not found.

- [ ] **Step 3: Config + implementation**

Config, after `glints`:

```js
  // Load choreography: depth -> rays bloom -> colonies drift in -> name.
  entrance: {
    duration: 2.6,
    coverEnd: 0.45,   // fraction of duration when the black cover is gone
    raysSpan: [0.1, 0.55],
    padsSpan: [0.25, 0.85],
    nameSpan: [0.62, 1.0],
  },
```

Create `src/scene/entranceSpec.js`:

```js
// The opening moment: pure timeline math, 0..duration seconds in, 0..1
// channel values out. Smoothstep everywhere so nothing snaps.
const smooth = (t) => { const c = Math.max(0, Math.min(1, t)); return c * c * (3 - 2 * c); };
const span = (t, [a, b], dur) => smooth((t / dur - a) / (b - a));

export function entrancePhases(t, cfg) {
  const e = cfg.entrance;
  return {
    cover: 1 - smooth(t / (e.duration * e.coverEnd)),
    rays: span(t, e.raysSpan, e.duration),
    name: span(t, e.nameSpan, e.duration),
    done: t >= e.duration,
  };
}

export function padReveal(t, index, total, cfg) {
  const e = cfg.entrance;
  const [a, b] = e.padsSpan;
  const spanLen = (b - a) * e.duration;
  const stagger = total > 1 ? index / (total - 1) : 0;
  const start = a * e.duration + stagger * spanLen * 0.55;
  return smooth((t - start) / (spanLen * 0.45));
}
```

Run: `npx vitest run test/entranceSpec.test.js` → PASS.

- [ ] **Step 4: Wire in `main.js`**

1. Imports: `import { entrancePhases, padReveal } from './scene/entranceSpec.js';` Also capture the shafts sprite: `const shaftsSprite = createLightShafts(app, config); overlay.addChild(shaftsSprite);` (replace the inline add).
2. Black cover on top of everything (after overlay children):

```js
import { Graphics } from 'pixi.js'; // add to the existing pixi import list
const entranceCover = new Graphics().rect(0, 0, app.screen.width, app.screen.height).fill(config.pond.bgColor);
entranceCover.alpha = motionOn ? 1 : 0;
overlay.addChild(entranceCover);
if (motionOn) { glassName.container.alpha = 0; cityGlass.container.alpha = 0; }
```

(`motionOn` must be computed before this block — move the `const motionOn = …` line up, above the overlay creation; it has no dependencies.)
3. In the ticker, first thing:

```js
    if (!entranceDone) {
      const ph = entrancePhases(elapsed, config);
      entranceCover.alpha = ph.cover;
      shaftsSprite.alpha = config.shafts.alpha * ph.rays;
      glassName.container.alpha = ph.name;
      cityGlass.container.alpha = ph.name;
      const totalPads = flowerSprites.length;
      for (let i = 3; i < flowerSprites.length; i++) { // skip the 3 link pads? no — include them
        // (links are indices 0..2; reveal everything)
      }
      for (let i = 0; i < flowerSprites.length; i++) {
        const rv = padReveal(elapsed, i, totalPads, config);
        flowerSprites[i].alpha = config.flowers.alphaByDepth[flowerSpecs[i].depth] * rv;
      }
      if (ph.done) {
        entranceDone = true;
        entranceCover.visible = false;
      }
    }
```

with `let entranceDone = !motionOn;` declared next to `let elapsed = 0;`. Remove the dead inner loop comment above — reveal all sprites including links (final code has ONE loop, shown second).

- [ ] **Step 5: Verify — tests + visual**

Run: `npm test` → PASS.
Visual: hard-reload the dev page and watch: darkness → rays bloom → colonies materialize in a sweep → name ripples in. Reload with `config.motion.forceReducedMotion = true` temporarily: scene appears complete and static immediately (no black screen). Revert the flag.

- [ ] **Step 6: Commit**

```bash
git add src/scene/entranceSpec.js src/main.js src/config.js test/entranceSpec.test.js
git commit -m "feat: entrance choreography - depth, rays, colonies, name"
```

---

### Task 14: Gust scheduler + pad lean + slow light drift

**Files:**
- Create: `src/scene/lightDrift.js` (pure), `test/lightDrift.test.js`
- Modify: `src/main.js` (scheduler + lean force + drift application)

**Interfaces:**
- Produces: `driftLight(elapsed, cfg)` → `{ caustic, ray, shaft }` multipliers (each drifting in `[1 - cfg.lightDrift.depth, 1 + cfg.lightDrift.depth]` on minute-scale periods, deterministic).
- Consumes: `waterField.spawnGust` + `waterField.flowAt` (Task 3); pond uniforms via `pond.mesh.shader.resources.pondUniforms.uniforms` — add a small setter instead: extend `createPondWater`'s return with `setLight(causticMul, rayMul)` writing `uCausticIntensity`/`uRayIntensity` from the cfg baselines.

- [ ] **Step 1: Failing test**

```js
// test/lightDrift.test.js
import { describe, it, expect } from 'vitest';
import { driftLight } from '../src/scene/lightDrift.js';
import { config } from '../src/config.js';

describe('driftLight', () => {
  it('stays inside the configured band and actually drifts', () => {
    const seen = new Set();
    for (let t = 0; t < 400; t += 13) {
      const d = driftLight(t, config);
      for (const v of [d.caustic, d.ray, d.shaft]) {
        expect(v).toBeGreaterThanOrEqual(1 - config.lightDrift.depth - 1e-9);
        expect(v).toBeLessThanOrEqual(1 + config.lightDrift.depth + 1e-9);
      }
      seen.add(d.caustic.toFixed(3));
    }
    expect(seen.size).toBeGreaterThan(5);
  });
});
```

Run: `npx vitest run test/lightDrift.test.js` → FAIL.

- [ ] **Step 2: Config + implementation**

Config, after `entrance`:

```js
  // The light breathes on a minutes-long cycle so a long visit never sees
  // a static scene.
  lightDrift: { depth: 0.3, periodSec: 140 },
```

Create `src/scene/lightDrift.js`:

```js
// Slow drift of the pond's light on incommensurate minute-scale periods.
export function driftLight(elapsed, cfg) {
  const d = cfg.lightDrift.depth;
  const p = cfg.lightDrift.periodSec;
  const w = (mul, phase) => 1 + d * Math.sin((elapsed / (p * mul)) * Math.PI * 2 + phase);
  return {
    caustic: w(1, 0),
    ray: w(1.37, 2.1),
    shaft: w(0.81, 4.2),
  };
}
```

Run: `npx vitest run test/lightDrift.test.js` → PASS.

- [ ] **Step 3: Wire scheduler, lean and drift in `main.js`**

1. `createPondWater` return gains (in `pondWater.js`):

```js
    setLight(causticMul, rayMul) {
      const u = shader.resources.pondUniforms.uniforms;
      u.uCausticIntensity = cfg.pond.causticIntensity * causticMul;
      u.uRayIntensity = cfg.pond.rayIntensity * rayMul;
    },
```

2. In `main.js`: `import { driftLight } from './scene/lightDrift.js';` and near the seeds `const gustRand = mulberry32(97); let gustTimer = 12;`
3. In the ticker after `waterField.update(dtSec)`:

```js
    // wind: occasional gust fronts sweep the pond
    gustTimer -= dtSec;
    if (gustTimer <= 0) {
      const fromLeft = gustRand() < 0.5;
      waterField.spawnGust({
        originX: fromLeft ? -100 : app.screen.width + 100,
        originY: app.screen.height * (0.2 + gustRand() * 0.6),
        dirX: fromLeft ? 1 : -1,
        dirY: (gustRand() - 0.5) * 0.5,
      });
      gustTimer = config.gusts.intervalMin + gustRand() * (config.gusts.intervalMax - config.gusts.intervalMin);
    }
```

4. In the flower-spec loop (where repulsion is applied), add the lean:

```js
      if (waterField.gusts.length) {
        const flow = waterField.flowAt(spec.x, spec.y);
        const wG = spec.letter ? config.links.cursorResist : 1;
        spec.vx += flow.x * wG * dtSec;
        spec.vy += flow.y * wG * dtSec;
      }
```

5. At the end of the ticker: `const dl = driftLight(elapsed, config); pond.setLight(dl.caustic, dl.ray); if (entranceDone) shaftsSprite.alpha = config.shafts.alpha * dl.shaft;`

- [ ] **Step 4: Verify — tests + visual**

Run: `npm test` → PASS.
Visual: temporarily set `gusts.intervalMin/Max` to `3/5`, watch a gust cross: pads lean and recover in a traveling wave, a faint shimmer band moves with it, glints streak. Restore the interval. Leave the tab open ~2 min: caustic/ray brightness noticeably breathes.

- [ ] **Step 5: Commit**

```bash
git add src/scene/lightDrift.js src/scene/pondWater.js src/main.js src/config.js test/lightDrift.test.js
git commit -m "feat: gust fronts with coherent pad lean + minutes-scale light drift"
```

---

### Task 15: Performance, degradation and final review

**Files:**
- Modify: `src/responsive/viewport.js` (mesh density helper), `src/main.js` (offscreen skip, frame probe), `test/viewport.test.js` (append)

**Interfaces:**
- Produces: `padMeshDensityForViewport(w, h, cfg)` in `viewport.js` — returns `cfg.pads.mesh` verbatim for large screens, `{ verticesX: 4, verticesY: 4 }` when `w * h < cfg.flowers.referenceArea * 0.6`.

- [ ] **Step 1: Failing test**

Append to `test/viewport.test.js`:

```js
describe('padMeshDensityForViewport', () => {
  it('full mesh on desktop, reduced on small screens', () => {
    expect(padMeshDensityForViewport(1920, 1080, config)).toEqual(config.pads.mesh);
    expect(padMeshDensityForViewport(390, 844, config)).toEqual({ verticesX: 4, verticesY: 4 });
  });
});
```

(Add `padMeshDensityForViewport` and `config` to the file's imports.) Run → FAIL. Implement in `viewport.js`:

```js
export function padMeshDensityForViewport(w, h, cfg) {
  if (w * h < cfg.flowers.referenceArea * 0.6) return { verticesX: 4, verticesY: 4 };
  return cfg.pads.mesh;
}
```

Run → PASS.

- [ ] **Step 2: Apply density + offscreen skip + probe in `main.js`**

1. Where pads are created, resolve density once: `const meshDensity = padMeshDensityForViewport(app.screen.width, app.screen.height, config);` and pass it through: change `createPadMesh(texture, cfg, rng)` to accept an optional `density = cfg.pads.mesh` and use it for `verticesX/Y`; call `createPadMesh(tex, config, padRng, meshDensity)`.
2. In the pad-mesh ticker loop, skip pads far offscreen:

```js
    for (let i = 0; i < flowerSprites.length; i++) {
      const pm = flowerSprites[i].padMesh;
      if (!pm) continue;
      const spec = flowerSpecs[i];
      if (spec.x < -250 || spec.x > app.screen.width + 250 || spec.y < -250 || spec.y > app.screen.height + 250) continue;
      updatePadMesh(pm, spec, waterField, config, dtSec);
    }
```

3. Frame probe (dev observability, matching the `window.__pond` pattern): at the top of the ticker `const frameStart = performance.now();` and at the very end `window.__pond.frameMs = performance.now() - frameStart;` (add `frameMs: 0` to the initial `window.__pond` object).

- [ ] **Step 3: Full verification pass**

1. `npm test` → entire suite PASS.
2. `npm run build` → completes without errors (catches any accidental non-`import.meta.env` usage).
3. Dev server: with DevTools → Performance, record 10 s including a gust + feed event + heavy cursor dragging. Expected: no long-task spikes from the ticker; `window.__pond.frameMs` steady under ~8 ms on this machine. If over budget, first suspects: `pads.bendPx` sampling (reduce `pads.mesh` to 4×4 globally) and `renderOcclusion` (raise `OCC_SCALE` to 6).
4. Full visual review — screenshot each: post-entrance rest state, mid-ripple colony flex, feed-event gulp, gust crossing, and a mobile-size viewport (resize to ~390×844; the resize listener reloads). Compare against `pre-realism-baseline` by checking out the tag locally if needed.
5. Fix-by-eye tuning pass over `config.js` values flagged "tune by eye" in earlier tasks (`colonies.*`, `pads.*`, `droplets.rMin/rMax`, `glints.gain`, `pond.occlusionStrength`).

- [ ] **Step 4: Commit and push**

```bash
git add -A src test docs
git commit -m "feat: perf degradation knobs, offscreen mesh skip, frame probe"
git push origin main
```

---

## Plan Self-Review (completed)

- **Spec coverage:** §0 WaterField → Tasks 1–3; §1 composition → Tasks 4–5; §2 dynamic pads (mesh/glint/meniscus/droplets/tether/variance-by-scale) → Tasks 6–8 (tethering = existing home-spring toward colony-relaxed homes, per spec; rim-curl/worn-edge variance flags were folded into scale/tint variance — the only spec item consciously thinned, noted for a future art pass); §3 koi → Tasks 9–10 (depth tint approximated by the feed-rise alpha boost; pads-heave-over-fish ships in Task 6); §4 light → Tasks 11–12; §5 entrance → Task 13; §6 wind + drift → Task 14; §7 perf/testing → Task 15 + per-task tests.
- **Placeholder scan:** no TBDs; every code step has complete code; "tune by eye" items are explicit config values with defaults that render.
- **Type consistency:** `heightAt(x, y)`/`slopeAt(x, y)`/`flowAt(x, y)` used identically in Tasks 1–3, 6, 8, 14; `updatePadMesh(pad, spec, field, cfg, dtSec)` — the `dtSec` parameter is introduced in Task 8 and used in Task 15's call site; `createPadMesh(texture, cfg, rng, density)` final signature reached by Task 15; `createFish(textures, cfg, sizeScale, renderer)` updated at both call sites in Task 9.
