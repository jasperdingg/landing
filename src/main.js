import { Application, Container, BlurFilter, Rectangle } from 'pixi.js';
import { config } from './config.js';
import { createPondWater } from './scene/pondWater.js';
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

const overlay = new Container();
app.stage.addChild(overlay);

const pond = createPondWater(app, config);
world.addChild(pond.mesh);

const particleCount = particleCountForViewport(app.screen.width, app.screen.height, config);
const particleSpecs = createParticleSpecs(particleCount, { width: app.screen.width, height: app.screen.height }, mulberry32(11), config);
const particles = createParticles(app, particleSpecs, config);
world.addChild(particles.container);
updateParticles(particles.sprites, particleSpecs);

const flowerLayers = [new Container(), new Container(), new Container()];
for (const layer of flowerLayers) world.addChild(layer);

const bounds = { width: app.screen.width, height: app.screen.height, margin: 120 };
const textures = await loadFlowerTextures(app, config);
const flowerCount = flowerCountForViewport(app.screen.width, app.screen.height, config);
const flowerSpecs = createFlowerSpecs(flowerCount, bounds, mulberry32(7), config);
const flowerSprites = renderFlowerField(flowerSpecs, textures, flowerLayers, config);
updateFlowerSprites(flowerSprites, flowerSpecs);

const reflections = createReflections(app, flowerSprites, flowerSpecs, config);
world.addChildAt(reflections.container, world.getChildIndex(flowerLayers[0]));

const shadows = createShadows(app, flowerSpecs, config);
world.addChildAt(shadows.container, world.getChildIndex(flowerLayers[0]));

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
    for (const p of particleSpecs) stepParticle(p, dtSec, elapsed, { width: app.screen.width, height: app.screen.height });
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
    ripples = stepRipples(ripples, dtSec, config);
    drawCursorDisplacement(cursorDisp, ripples, config);
  });
}

let resizeTimer;
window.addEventListener('resize', () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => window.location.reload(), 250);
});
