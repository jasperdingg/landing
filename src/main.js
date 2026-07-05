import { Application, Container, BlurFilter, Rectangle } from 'pixi.js';
import { config } from './config.js';
import { createPondWater } from './scene/pondWater.js';
import { createVignette } from './scene/vignette.js';
import { createLightShafts } from './scene/lightShafts.js';
import { sampleNamePoints, createNameGlow } from './scene/nameText.js';
import { createAmbientDisplacement, stepAmbientDisplacement } from './scene/ambientDisplacement.js';
import { mulberry32 } from './util/rng.js';
import { createFlowerSpecs, stepFlowerSpec, resolveFlowerCollisions } from './scene/flowerSpec.js';
import { loadFlowerTextures, renderFlowerField, updateFlowerSprites } from './scene/flowers.js';
import { createReflections, updateReflections } from './scene/reflections.js';
import { createShadows, updateShadows } from './scene/shadows.js';
import { spawnRipple, stepRipples } from './input/ripples.js';
import { attachPointer } from './input/pointer.js';
import { repulsionForce } from './input/repulsion.js';
import { createCursorDisplacement, drawCursorDisplacement } from './input/cursorDisplacement.js';
import { createParticleSpecs, stepParticle } from './scene/particleSpec.js';
import { createParticles, updateParticles } from './scene/particles.js';
import { flowerCountForViewport, particleCountForViewport, prefersReducedMotion } from './responsive/viewport.js';
import { createFishState, stepFish } from './scene/fishSpec.js';
import { loadFishTextures, createFish, updateFish } from './scene/fish.js';

const app = new Application();
await app.init({
  background: config.pond.bgColor,
  resizeTo: window,
  antialias: true,
  resolution: Math.min(window.devicePixelRatio || 1, 2),
  autoDensity: true,
});
document.getElementById('app').appendChild(app.canvas);

const world = new Container();
app.stage.addChild(world);

const pond = createPondWater(app, config);
world.addChild(pond.mesh);

const particleCount = particleCountForViewport(app.screen.width, app.screen.height, config);
const particleBounds = { width: app.screen.width, height: app.screen.height };
const particleSpecs = createParticleSpecs(particleCount, particleBounds, mulberry32(11), config);
const particles = createParticles(particleSpecs, config);
world.addChild(particles.container);
updateParticles(particles.sprites, particleSpecs);

const flowerLayers = [new Container(), new Container(), new Container()];
for (const layer of flowerLayers) world.addChild(layer);

const bounds = { width: app.screen.width, height: app.screen.height, margin: 120 };
const { textures, names } = await loadFlowerTextures(app, config);

// The name, written in living flora: sample the letterforms into points that
// become pinned homes for small blossoms, plus a soft glow in the water.
const nameWidth = Math.max(
  config.name.minWidth,
  Math.min(config.name.maxWidth, app.screen.width * config.name.widthFrac),
);
const nameScale = nameWidth / config.name.maxWidth;
const spacing = Math.max(20, config.name.spacing * nameScale);
const { points: rawPoints, canvas: nameCanvas } = sampleNamePoints(config.name.text, nameWidth, spacing);
const nameCx = app.screen.width / 2;
const nameCy = app.screen.height * config.name.yFrac;
const letterIndices = names
  .map((n, i) => (/waterlily|hyacinth|placeholder/.test(n) ? i : -1))
  .filter((i) => i >= 0);
const layout = {
  points: rawPoints.map((p) => ({ x: nameCx + p.x, y: nameCy + p.y })),
  textureIndices: letterIndices.length ? letterIndices : names.map((_, i) => i),
  sizePx: Math.max(30, config.name.letterSizePx * nameScale),
  radius: Math.max(9, config.name.letterRadius * nameScale),
  avoid: {
    x: nameCx - nameCanvas.width / 2 - config.name.avoidMargin,
    y: nameCy - nameCanvas.height / 2 - config.name.avoidMargin,
    w: nameCanvas.width + config.name.avoidMargin * 2,
    h: nameCanvas.height + config.name.avoidMargin * 2,
  },
};
const nameGlow = createNameGlow(nameCanvas, config);
nameGlow.x = nameCx;
nameGlow.y = nameCy;
world.addChildAt(nameGlow, world.getChildIndex(particles.container));

const flowerCount = flowerCountForViewport(app.screen.width, app.screen.height, config);
const flowerSpecs = createFlowerSpecs(flowerCount, bounds, mulberry32(7), config, layout);
const flowerSprites = renderFlowerField(flowerSpecs, textures, flowerLayers, config);
updateFlowerSprites(flowerSprites, flowerSpecs);

const reflections = createReflections(app, flowerSprites, flowerSpecs, config);
world.addChildAt(reflections.container, world.getChildIndex(flowerLayers[0]));

const shadows = createShadows(flowerSpecs, config);
world.addChildAt(shadows.container, world.getChildIndex(flowerLayers[0]));

const fishTextures = await loadFishTextures();
const fishes = [];
if (fishTextures) {
  const defs = [
    { variant: 'goldfish', seed: 23, delay: 0.6, sizeScale: 1 },
    { variant: 'shubunkin', seed: 57, delay: 4.5, sizeScale: 0.86 },
    { variant: 'benigoi', seed: 91, delay: 9, sizeScale: 0.93 },
  ];
  for (const d of defs) {
    if (!fishTextures[d.variant]) continue;
    const state = createFishState();
    state.timer = d.delay;
    const sprites = createFish(fishTextures[d.variant], config, d.sizeScale);
    world.addChildAt(sprites.container, world.getChildIndex(reflections.container));
    fishes.push({ state, sprites, rand: mulberry32(d.seed), lastRippleAt: 0 });
  }
  // dev observability: live fish states in the console (mutated in place)
  window.__pond = { fishes };
}

flowerLayers.forEach((layer, depth) => {
  const b = config.flowers.blurByDepth[depth];
  if (b > 0) {
    layer.filters = [new BlurFilter({ strength: b })];
    layer.filterArea = new Rectangle(0, 0, app.screen.width, app.screen.height);
  }
});

const ambient = createAmbientDisplacement(app, config);
const cursorDisp = createCursorDisplacement(app, config);
world.filters = [ambient.filter, cursorDisp.filter];

// undisplaced grade above the water world: emerald vignette + light shafts
const overlay = new Container();
app.stage.addChild(overlay);
overlay.addChild(createVignette(app, config));
overlay.addChild(createLightShafts(app, config));

let elapsed = 0;

let ripples = [];
let pointer = { x: -9999, y: -9999, active: false };
let lastRippleAt = 0;

const motionOn = !prefersReducedMotion(window.matchMedia?.bind(window)) && !config.motion.forceReducedMotion;

attachPointer(app.canvas, {
  onMove: (p) => {
    pointer = { x: p.x, y: p.y, active: true };
    if (motionOn && elapsed * 1000 - lastRippleAt >= config.ripples.spawnIntervalMs) {
      ripples.push(spawnRipple(p.x, p.y, config));
      lastRippleAt = elapsed * 1000;
    }
  },
  onLeave: () => { pointer.active = false; },
});

if (motionOn) {
  app.ticker.add((ticker) => {
    const dtSec = ticker.deltaMS / 1000;
    pond.step(dtSec);
    for (const p of particleSpecs) stepParticle(p, dtSec, elapsed, particleBounds);
    updateParticles(particles.sprites, particleSpecs);
    stepAmbientDisplacement(ambient, dtSec, config);
    elapsed += dtSec;
    for (const spec of flowerSpecs) {
      if (pointer.active) {
        const f = repulsionForce(spec.x, spec.y, pointer.x, pointer.y, config.repulsion.radius, config.repulsion.strength);
        spec.vx += f.x * dtSec;
        spec.vy += f.y * dtSec;
      }
      stepFlowerSpec(spec, dtSec, elapsed, config);
    }
    // Soft core: gradually ease any flower the cursor sits on out of the way
    // (smooth, frame-independent — not a hard snap) so it can't be passed over.
    if (pointer.active) {
      const core = config.repulsion.coreRadius;
      const f = Math.min(1, config.repulsion.coreRate * dtSec);
      for (const spec of flowerSpecs) {
        const dx = spec.x - pointer.x;
        const dy = spec.y - pointer.y;
        const d = Math.hypot(dx, dy);
        const min = core + spec.radius;
        if (d < min && d > 0.001) {
          const push = (min - d) * f;
          const nx = dx / d;
          const ny = dy / d;
          spec.x += nx * push;
          spec.y += ny * push;
          spec.vx += nx * push;
          spec.vy += ny * push;
        }
      }
    }
    resolveFlowerCollisions(flowerSpecs, config);
    updateFlowerSprites(flowerSprites, flowerSpecs);
    updateReflections(reflections.sprites, flowerSprites, flowerSpecs, config);
    updateShadows(shadows.sprites, flowerSpecs, config);
    for (const f of fishes) {
      stepFish(f.state, dtSec, elapsed, bounds, config, f.rand);
      updateFish(f.sprites, f.state, config);
      if (f.state.phase === 'swim') {
        if (elapsed * 1000 - f.lastRippleAt >= config.fish.rippleIntervalMs
            && f.state.x > 0 && f.state.x < bounds.width
            && f.state.y > 0 && f.state.y < bounds.height) {
          ripples.push(spawnRipple(f.state.x, f.state.y, config));
          f.lastRippleAt = elapsed * 1000;
        }
        for (const spec of flowerSpecs) {
          const push = repulsionForce(spec.x, spec.y, f.state.x, f.state.y, config.fish.repulseRadius, config.fish.repulseStrength);
          // letter blossoms mostly hold the name against passing fish
          const w = spec.letter ? 0.25 : 1;
          spec.vx += push.x * w * dtSec;
          spec.vy += push.y * w * dtSec;
        }
      }
    }
    // fish avoid each other: soft mutual separation while both are swimming
    for (let i = 0; i < fishes.length; i++) {
      for (let j = i + 1; j < fishes.length; j++) {
        const a = fishes[i].state;
        const b = fishes[j].state;
        if (a.phase !== 'swim' || b.phase !== 'swim') continue;
        const sep = repulsionForce(a.x, a.y, b.x, b.y, config.fish.separationRadius, config.fish.separationStrength);
        a.x += sep.x * dtSec;
        a.y += sep.y * dtSec;
        b.x -= sep.x * dtSec;
        b.y -= sep.y * dtSec;
      }
    }
    ripples = stepRipples(ripples, dtSec, config);
    drawCursorDisplacement(cursorDisp, ripples, config);
  });
}

let resizeTimer;
window.addEventListener('resize', () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => window.location.reload(), 250);
});
