import '@fontsource/cormorant-garamond/600.css';
import '@fontsource/cormorant-garamond/700.css';
import '@fontsource/pacifico/400.css';
import { Application, Assets, Container, BlurFilter, Graphics, Matrix, Rectangle, RenderTexture, Sprite, Text } from 'pixi.js';
import { config } from './config.js';
import { createPondWater } from './scene/pondWater.js';
import { createVignette } from './scene/vignette.js';
import { createLightShafts } from './scene/lightShafts.js';
import { createGlassName } from './scene/nameGlass.js';
import { createAmbientDisplacement, stepAmbientDisplacement } from './scene/ambientDisplacement.js';
import { mulberry32 } from './util/rng.js';
import { createColonySpecs, stepFlowerSpec, resolveFlowerCollisions } from './scene/flowerSpec.js';
import { loadFlowerTextures, renderFlowerField, updateFlowerSprites } from './scene/flowers.js';
import { createReflections, updateReflections } from './scene/reflections.js';
import { createShadows, updateShadows, createShadowTexture } from './scene/shadows.js';
import { spawnRipple, stepRipples, rippleRadius, rippleAlpha } from './input/ripples.js';
import { causticAt } from './scene/causticSample.js';
import { attachPointer } from './input/pointer.js';
import { repulsionForce } from './input/repulsion.js';
import { createCursorDisplacement, drawCursorDisplacement } from './input/cursorDisplacement.js';
import { createSurfaceGlints } from './scene/surfaceGlints.js';
import { createParticleSpecs, stepParticle } from './scene/particleSpec.js';
import { createParticles, updateParticles } from './scene/particles.js';
import { flowerCountForViewport, particleCountForViewport, prefersReducedMotion, padMeshDensityForViewport } from './responsive/viewport.js';
import { createFishState, stepFish } from './scene/fishSpec.js';
import { createFeedState, stepFeed, feedVisual } from './scene/feedSpec.js';
import { loadFishTextures, createFish, updateFish } from './scene/fish.js';
import { createWaterField } from './scene/waterField.js';
import { createPadMesh, updatePadMesh } from './scene/padMesh.js';
import { entrancePhases, padReveal } from './scene/entranceSpec.js';
import { driftLight } from './scene/lightDrift.js';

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
const waterField = createWaterField(config);
const { textures, names } = await loadFlowerTextures(app, config);

// Clickable link pads: engraved lily pads anchored in the lower-right,
// living in the same physics as everything else.
const LINKS = [
  { key: 'github', label: 'GitHub', url: 'https://github.com/jasperdingg' },
  { key: 'linkedin', label: 'LinkedIn', url: 'https://www.linkedin.com/in/jasper-ding-4119262a5/' },
  { key: 'email', label: 'Email', url: 'mailto:noxlawl@gmail.com' },
];
const linkTexturesRaw = await Promise.all(
  LINKS.map((l) => Assets.load(`${import.meta.env.BASE_URL}links/linkpad-${l.key}.png`).catch(() => null)),
);
const linksReady = linkTexturesRaw.every(Boolean);
let linkLayout = null;
if (linksReady) {
  const firstLinkIndex = textures.length;
  textures.push(...linkTexturesRaw);
  const w = app.screen.width;
  const h = app.screen.height;
  // scattered across the pond: GitHub lower-right, LinkedIn left-middle,
  // Email upper-right (the name owns the upper-left)
  const spots = [
    { x: Math.max(150, w - 210), y: h - 190 },
    { x: Math.min(220, w * 0.14), y: h * 0.58 },
    { x: Math.max(180, w - 260), y: h * 0.26 },
  ];
  const zone = (p) => ({ x: p.x - 170, y: p.y - 170, w: 340, h: 340 });
  linkLayout = {
    points: spots.map((p, i) => ({ ...p, textureIndex: firstLinkIndex + i })),
    textureIndices: [firstLinkIndex],
    sizePx: config.links.sizePx,
    radius: config.links.radius,
    avoid: spots.map(zone),
  };
}

const nameFontPx = Math.max(74, Math.min(156, app.screen.width * 0.08));
// the name and its sub-line own the upper-left: nothing spawns beneath them
const nameZone = { x: 0, y: 0, w: 38 + nameFontPx * 7.2, h: nameFontPx * 2.4 };
if (linkLayout) linkLayout.avoid.push(nameZone);
else linkLayout = { avoid: [nameZone] };

const flowerCount = flowerCountForViewport(app.screen.width, app.screen.height, config);
const flowerSpecs = createColonySpecs(flowerCount, bounds, mulberry32(7), config, linkLayout);
if (linksReady) {
  // link pads keep their engraved marks upright: no spin, a slight fixed tilt
  for (let i = 0; i < LINKS.length; i++) {
    flowerSpecs[i].spin = 0;
    flowerSpecs[i].rotation = (i - 1) * 0.12;
  }
}
const padRng = mulberry32(41);
const meshDensity = padMeshDensityForViewport(app.screen.width, app.screen.height, config);
const flowerSprites = renderFlowerField(flowerSpecs, textures, flowerLayers, config, names, (tex) => createPadMesh(tex, config, padRng, meshDensity));
updateFlowerSprites(flowerSprites, flowerSpecs);

const reflections = createReflections(app, flowerSprites, flowerSpecs, config);
world.addChildAt(reflections.container, world.getChildIndex(flowerLayers[0]));

const shadows = createShadows(flowerSpecs, config);
world.addChildAt(shadows.container, world.getChildIndex(flowerLayers[0]));

const glints = createSurfaceGlints(app, config);
world.addChild(glints.sprite);

// caustic occlusion: pad silhouettes rendered small + soft, sampled by the
// pond shader so the light dapple dies under the colonies
const OCC_SCALE = 4;
const occRT = RenderTexture.create({
  width: Math.ceil(app.screen.width / OCC_SCALE),
  height: Math.ceil(app.screen.height / OCC_SCALE),
});
const occContainer = new Container();
const occMatrix = new Matrix(1 / OCC_SCALE, 0, 0, 1 / OCC_SCALE, 0, 0);
const occSprites = [];
{
  const tex = createShadowTexture('255,255,255'); // soft radial blob, white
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
    const sprites = createFish(fishTextures[d.variant], config, d.sizeScale, app.renderer);
    world.addChildAt(sprites.container, world.getChildIndex(reflections.container));
    const rand = mulberry32(d.seed);
    const feed = createFeedState();
    feed.timer = 14 + defs.indexOf(d) * 9;
    // easter egg: poking a fish startles it — it darts off with a splash
    sprites.container.eventMode = 'static';
    sprites.container.cursor = 'pointer';
    sprites.container.on('pointertap', () => {
      if (state.phase !== 'swim') return;
      state.heading += (rand() - 0.5) * 2.6;
      state.speed = Math.max(state.speed, config.fish.speedMax * 1.2);
      state.speedTarget = config.fish.speedMax * config.fish.burstFactor * 1.15;
      state.burstTimer = 1.4;
      for (let k = 0; k < 3; k++) {
        ripples.push(spawnRipple(state.x + (rand() - 0.5) * 60, state.y + (rand() - 0.5) * 60, config));
      }
    });
    fishes.push({ state, sprites, rand, lastRippleAt: 0, feed });
  }
}

// the deep ones: karasu koi gliding far below the canopy — blurred and
// dark, under every pad and even the drifting motes. Too deep to touch the
// surface: they spawn no ripples and never push the flora around.
const deepFishes = [];
if (fishTextures) {
  const deepCfg = { ...config, fish: { ...config.fish, ...config.deepFish } };
  // three deep koi, each its own dark colourway
  const defs = [
    { variant: 'karasu', seed: 133, delay: 6, sizeScale: 1 },
    { variant: 'midnight', seed: 167, delay: 15, sizeScale: 0.84 },
    { variant: 'umbra', seed: 201, delay: 26, sizeScale: 0.92 },
  ];
  for (const d of defs) {
    if (!fishTextures[d.variant]) continue;
    const state = createFishState();
    state.timer = d.delay;
    const sprites = createFish(fishTextures[d.variant], deepCfg, d.sizeScale, app.renderer);
    sprites.container.filters = [new BlurFilter({ strength: config.deepFish.blur })];
    world.addChildAt(sprites.container, world.getChildIndex(particles.container));
    deepFishes.push({ state, sprites, rand: mulberry32(d.seed), cfg: deepCfg });
  }
}
// dev observability: live fish states in the console (mutated in place)
window.__pond = { fishes, deepFishes, flowerSprites, frameMs: 0 };

// the liquid-glass plate floats on the water itself — inside `world`, so the
// wobble and every cursor ripple bend the glass; the pond frosts through it
await document.fonts.ready;
const glassName = createGlassName('Jasper Ding', nameFontPx);
const glassNameBaseY = 26;
glassName.container.x = 38;
glassName.container.y = glassNameBaseY;
glassName.container.pivot.set(0, 0);
let glassJVel = 0; // jelly spring velocity — Liquid Glass flexes like gel
glassName.container.eventMode = 'static';
glassName.container.on('pointertap', () => {
  glassJVel -= 0.9; // squash, then the spring overshoots — gel press
  ripples.push(spawnRipple(glassName.container.x + glassName.width / 2, glassName.container.y + glassName.height / 2, config));
});
world.addChild(glassName.container);

// smaller glass sub-line — the location, same script font and glass
// treatment, left-aligned under the name
const cityFontPx = Math.round(nameFontPx * 0.3);
const cityGlass = createGlassName('San Ramon, California', cityFontPx);
// start the sub-line under the J's vertical stroke: the name's text inset
// plus a small indent past the J's leading flourish
cityGlass.container.x = Math.round(38 + 0.5 * (nameFontPx - cityFontPx) + nameFontPx * 0.3);
const cityBaseY = Math.round(glassNameBaseY + nameFontPx * 1.54);
cityGlass.container.y = cityBaseY;
world.addChild(cityGlass.container);

// live refraction capture: the scene behind each plate, re-rendered every
// frame into that plate's underlay (the plates are hidden during capture to
// avoid recursion, and the world's ripple filters are bypassed — the glass
// adds its own lensing via the letterform normal map)
const UPAD = 50;
const glassPlates = [glassName, cityGlass];
for (const g of glassPlates) {
  g.underRT = RenderTexture.create({
    width: Math.ceil(g.width + UPAD * 2),
    height: Math.ceil(g.height + UPAD * 2),
  });
  g.underlay.texture = g.underRT;
  g.underlay.x = -UPAD;
  g.underlay.y = -UPAD;
}
const capMatrix = new Matrix();
function captureGlass(g) {
  for (const p of glassPlates) p.container.visible = false;
  const savedFilters = world.filters;
  world.filters = null;
  capMatrix.tx = -(g.container.x - UPAD);
  capMatrix.ty = -(g.container.y - UPAD);
  app.renderer.render({ container: world, target: g.underRT, transform: capMatrix, clear: true });
  world.filters = savedFilters;
  for (const p of glassPlates) p.container.visible = true;
}
function captureAllGlass() { for (const g of glassPlates) captureGlass(g); }

// the water lights each glass plate: the glint tracks the cursor + caustics,
// env reflections slide, bevel edges twinkle and a streak periodically sweeps
function updateGlassLight(g, dtSec, { rotate = true } = {}) {
  const ncx = g.container.x + g.width / 2;
  const ncy = g.container.y + g.height / 2;
  const dxn = pointer.active ? Math.max(-1, Math.min(1, (pointer.x - ncx) / 420)) : Math.sin(elapsed * 0.35) * 0.5;
  const dyn = pointer.active ? Math.max(-1, Math.min(1, (pointer.y - ncy) / 320)) : Math.cos(elapsed * 0.28) * 0.4;
  const ease = Math.min(1, 5 * dtSec);
  // sample the pond's actual caustic field under left / middle / right
  const sw = app.screen.width;
  const sh = app.screen.height;
  const cL = causticAt((ncx - g.width * 0.4) / sw, ncy / sh, elapsed, config);
  const cM = causticAt(ncx / sw, ncy / sh, elapsed, config);
  const cR = causticAt((ncx + g.width * 0.4) / sw, ncy / sh, elapsed, config);
  const caustic = (cL + cM + cR) / 3;
  const causticBias = cR - cL; // light leans toward the brighter water
  // ripples passing beneath the plate flare the glass
  let rippleFlare = 0;
  for (const r of ripples) {
    const ringDist = Math.abs(Math.hypot(r.x - ncx, r.y - ncy) - rippleRadius(r, config));
    if (ringDist < config.ripples.ring.thickness * 2.2) {
      rippleFlare = Math.max(rippleFlare, rippleAlpha(r, config) * 0.5);
    }
  }
  g.glint.x += ((dxn + causticBias * 1.6) * g.width * 0.075 - g.glint.x) * ease;
  g.glint.y += (dyn * g.height * 0.11 - g.glint.y) * ease;
  const dist = pointer.active ? Math.hypot(pointer.x - ncx, pointer.y - ncy) : 9999;
  const glow = dist < 420 ? 1 - dist / 420 : 0;
  const lightTarget = Math.min(0.85, 0.34 + glow * 0.22 + caustic * 1.1 + rippleFlare);
  g.glint.alpha += (lightTarget - g.glint.alpha) * Math.min(1, 7 * dtSec);
  if (rotate) g.container.rotation += (dxn * 0.012 - g.container.rotation) * ease;
  // environment reflections slide across the glass (drift + cursor parallax)
  g.env.tilePosition.x = -elapsed * 7 - dxn * 42;
  g.env.tilePosition.y = -elapsed * 4 - dyn * 30;
  g.env.alpha += (0.06 + caustic * 0.35 + glow * 0.08 - g.env.alpha) * ease;
  // bevel edges twinkle as the water's light crosses them
  const edgeTarget = Math.min(0.8, 0.28 + caustic * 1.8 + rippleFlare * 1.3 + glow * 0.18);
  g.edge.alpha += (edgeTarget - g.edge.alpha) * Math.min(1, 9 * dtSec);
  // every so often a streak of light glances across the whole word
  const sweepPeriod = 7.5;
  const ph = elapsed % sweepPeriod;
  if (ph < 1.5) {
    const p = ph / 1.5;
    const eased = p * p * (3 - 2 * p);
    g.sweep.x = -g.sweep.width + eased * (g.width + g.sweep.width * 2);
    g.sweep.alpha = Math.sin(p * Math.PI) * 0.8;
  } else {
    g.sweep.alpha = 0;
  }
}
captureAllGlass(); // once immediately so reduced-motion still gets glass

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

const motionOn = !prefersReducedMotion(window.matchMedia?.bind(window)) && !config.motion.forceReducedMotion;

// undisplaced grade above the water world: emerald vignette + light shafts
const overlay = new Container();
app.stage.addChild(overlay);
overlay.addChild(createVignette(app, config));
const shaftsSprite = createLightShafts(app, config);
overlay.addChild(shaftsSprite);

// entrance choreography: a black cover fades from full to none while the
// name plates stay hidden until their beat — see scene/entranceSpec.js
const entranceCover = new Graphics().rect(0, 0, app.screen.width, app.screen.height).fill(config.pond.bgColor);
entranceCover.alpha = motionOn ? 1 : 0;
overlay.addChild(entranceCover);
if (motionOn) { glassName.container.alpha = 0; cityGlass.container.alpha = 0; }

// link pad interactivity: hover glow + label, click opens the link
const LINK_BASE_TINT = config.flowers.tintByDepth[2];
const linkObjs = [];
function positionLinkLabel(o) {
  o.label.x = o.spec.x;
  o.label.y = o.spec.y - o.spec.radius - 16;
}
if (linksReady) {
  await document.fonts.ready;
  for (let i = 0; i < LINKS.length; i++) {
    const spec = flowerSpecs[i];
    const sprite = flowerSprites[i];
    const def = LINKS[i];
    sprite.eventMode = 'static';
    sprite.cursor = 'pointer';
    const label = new Text({
      text: def.label,
      style: {
        fontFamily: "'Cormorant Garamond', Georgia, serif",
        fontWeight: '600',
        fontSize: 27,
        fill: 0xf1ead8,
        dropShadow: { alpha: 0.9, blur: 6, color: 0x02140d, distance: 2 },
      },
    });
    label.anchor.set(0.5, 1);
    label.alpha = 0;
    overlay.addChild(label);
    const obj = { spec, sprite, label, hovered: false, baseScale: sprite.scale.x };
    positionLinkLabel(obj);
    sprite.on('pointerover', () => {
      obj.hovered = true;
      if (!motionOn) {
        positionLinkLabel(obj);
        label.alpha = 1;
      }
    });
    sprite.on('pointerout', () => {
      obj.hovered = false;
      if (!motionOn) label.alpha = 0;
    });
    sprite.on('pointertap', () => {
      if (def.url.startsWith('mailto:')) window.location.href = def.url;
      else window.open(def.url, '_blank', 'noopener');
    });
    linkObjs.push(obj);
  }
}

let elapsed = 0;
let entranceDone = !motionOn;

let ripples = [];
let pointer = { x: -9999, y: -9999, active: false };
let lastRippleAt = 0;

const gustRand = mulberry32(97);
let gustTimer = 12;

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
    const frameStart = performance.now();
    const dtSec = ticker.deltaMS / 1000;
    if (!entranceDone) {
      const ph = entrancePhases(elapsed, config);
      entranceCover.alpha = ph.cover;
      shaftsSprite.alpha = config.shafts.alpha * ph.rays;
      glassName.container.alpha = ph.name;
      cityGlass.container.alpha = ph.name;
      const totalPads = flowerSprites.length;
      for (let i = 0; i < flowerSprites.length; i++) {
        const rv = padReveal(elapsed, i, totalPads, config);
        flowerSprites[i].alpha = config.flowers.alphaByDepth[flowerSpecs[i].depth] * rv;
      }
      if (ph.done) {
        entranceDone = true;
        entranceCover.visible = false;
      }
    }
    pond.step(dtSec);
    waterField.update(dtSec);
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
    waterField.setRipples(ripples);
    const bulges = [];
    for (const f of fishes) {
      if (f.state.phase !== 'swim') continue;
      bulges.push({
        x: f.state.x,
        y: f.state.y,
        amp: config.waterField.fishBulge.ampPx * (f.feed && (f.feed.phase === 'gulp') ? config.feed.bulgeBoost : 1),
        radius: config.waterField.fishBulge.radius,
      });
    }
    waterField.setBulges(bulges);
    for (const p of particleSpecs) stepParticle(p, dtSec, elapsed, particleBounds);
    updateParticles(particles.sprites, particleSpecs);
    stepAmbientDisplacement(ambient, dtSec, config);
    elapsed += dtSec;
    for (const spec of flowerSpecs) {
      if (pointer.active) {
        const f = repulsionForce(spec.x, spec.y, pointer.x, pointer.y, config.repulsion.radius, config.repulsion.strength);
        // link pads barely budge under the cursor so they're easy to click
        const wCur = spec.letter ? config.links.cursorResist : 1;
        spec.vx += f.x * wCur * dtSec;
        spec.vy += f.y * wCur * dtSec;
      }
      if (waterField.gusts.length) {
        const flow = waterField.flowAt(spec.x, spec.y);
        const wG = spec.letter ? config.links.cursorResist : 1;
        spec.vx += flow.x * wG * dtSec;
        spec.vy += flow.y * wG * dtSec;
      }
      stepFlowerSpec(spec, dtSec, elapsed, config, waterField);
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
          // link pads stay put under the cursor — you're about to click them
          const push = (min - d) * f * (spec.letter ? config.links.cursorResist : 1);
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
    for (let i = 0; i < flowerSprites.length; i++) {
      const pm = flowerSprites[i].padMesh;
      if (!pm) continue;
      const spec = flowerSpecs[i];
      if (spec.x < -250 || spec.x > app.screen.width + 250 || spec.y < -250 || spec.y > app.screen.height + 250) continue; // 250px offscreen margin: pads beyond this can't visibly flex into view
      updatePadMesh(pm, spec, waterField, config, dtSec);
    }
    renderOcclusion();
    updateReflections(reflections.sprites, flowerSprites, flowerSpecs, config);
    updateShadows(shadows.sprites, flowerSpecs, config);
    for (const f of fishes) {
      const feedOut = stepFeed(f.feed, f.state, bounds, dtSec, config, f.rand);
      for (const r of feedOut.ripples) ripples.push(spawnRipple(r.x, r.y, config));
      stepFish(f.state, dtSec, elapsed, bounds, config, f.rand);
      updateFish(f.sprites, f.state, config);
      const vis = feedVisual(f.feed);
      const boost = 1 + vis.scaleBoost * config.feed.scaleBoost;
      f.sprites.container.scale.set(boost);
      f.sprites.container.alpha = config.fish.alpha * (1 + vis.alphaBoost * 0.05);
      if (f.state.phase === 'swim') {
        if (elapsed * 1000 - f.lastRippleAt >= config.fish.rippleIntervalMs
            && f.state.x > 0 && f.state.x < bounds.width
            && f.state.y > 0 && f.state.y < bounds.height) {
          ripples.push(spawnRipple(f.state.x, f.state.y, config));
          f.lastRippleAt = elapsed * 1000;
        }
        for (const spec of flowerSpecs) {
          const push = repulsionForce(spec.x, spec.y, f.state.x, f.state.y, config.fish.repulseRadius, config.fish.repulseStrength);
          // anchored link pads mostly hold their ground against passing fish
          const w = spec.letter ? 0.12 : 1;
          spec.vx += push.x * w * dtSec;
          spec.vy += push.y * w * dtSec;
        }
      }
    }
    // the deep karasu only swim — no ripples, no flora pushes
    for (const d of deepFishes) {
      stepFish(d.state, dtSec, elapsed, bounds, d.cfg, d.rand);
      updateFish(d.sprites, d.state, d.cfg);
    }
    // deep fish keep loosely apart from one another (never from the koi
    // above — they pass beneath them on a different plane)
    for (let i = 0; i < deepFishes.length; i++) {
      for (let j = i + 1; j < deepFishes.length; j++) {
        const a = deepFishes[i].state;
        const b = deepFishes[j].state;
        if (a.phase !== 'swim' || b.phase !== 'swim') continue;
        const sep = repulsionForce(a.x, a.y, b.x, b.y, config.fish.separationRadius, config.fish.separationStrength);
        a.x += sep.x * dtSec;
        a.y += sep.y * dtSec;
        b.x -= sep.x * dtSec;
        b.y -= sep.y * dtSec;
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
    // liquid glass: bob both plates on the water, then refresh the refracted
    // scene behind each
    glassName.container.y = glassNameBaseY + Math.sin(elapsed * 0.7) * 3;
    cityGlass.container.y = cityBaseY + Math.sin(elapsed * 0.7) * 3;
    captureAllGlass();
    // jelly spring — the name flexes and overshoots like gel (Liquid Glass);
    // a click squashes it and the spring rests back at 1× (no hover zoom)
    {
      glassJVel += (1 - glassName.container.scale.x) * 130 * dtSec;
      glassJVel *= Math.max(0, 1 - 7 * dtSec);
      const js = glassName.container.scale.x + glassJVel * dtSec;
      glassName.container.scale.set(js, js * (1 - glassJVel * 0.06)); // squash/stretch
    }
    updateGlassLight(glassName, dtSec);
    updateGlassLight(cityGlass, dtSec, { rotate: false });
    for (const o of linkObjs) {
      positionLinkLabel(o);
      o.label.alpha += ((o.hovered ? 1 : 0) - o.label.alpha) * Math.min(1, 9 * dtSec);
      const targetScale = o.baseScale * (o.hovered ? 1.07 : 1);
      const s = o.sprite.scale.x + (targetScale - o.sprite.scale.x) * Math.min(1, 10 * dtSec);
      o.sprite.scale.set(s);
      o.sprite.tint = o.hovered ? 0xffffff : LINK_BASE_TINT;
    }
    ripples = stepRipples(ripples, dtSec, config);
    drawCursorDisplacement(cursorDisp, ripples, config);
    glints.draw(ripples, waterField.gusts, elapsed, config);
    const dl = driftLight(elapsed, config);
    pond.setLight(dl.caustic, dl.ray);
    if (entranceDone) shaftsSprite.alpha = config.shafts.alpha * dl.shaft;
    window.__pond.frameMs = performance.now() - frameStart;
  });
}

let resizeTimer;
window.addEventListener('resize', () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => window.location.reload(), 250);
});
