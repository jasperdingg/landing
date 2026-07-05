import { Application, Container } from 'pixi.js';
import { config } from './config.js';
import { createWaterSprite } from './scene/waterLayer.js';
import { createCaustics, stepCaustics } from './scene/caustics.js';
import { createVignette } from './scene/vignette.js';
import { createAmbientDisplacement, stepAmbientDisplacement } from './scene/ambientDisplacement.js';
import { mulberry32 } from './util/rng.js';
import { createFlowerSpecs, stepFlowerSpec } from './scene/flowerSpec.js';
import { loadFlowerTextures, renderFlowerField, updateFlowerSprites } from './scene/flowers.js';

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

const overlay = new Container();
app.stage.addChild(overlay);

world.addChild(createWaterSprite(app, config));

const caustics = createCaustics(app, config);
world.addChild(caustics);

const flowerLayers = [new Container(), new Container(), new Container()];
for (const layer of flowerLayers) world.addChild(layer);

const bounds = { width: app.screen.width, height: app.screen.height, margin: 120 };
const textures = await loadFlowerTextures(app, config);
const flowerSpecs = createFlowerSpecs(config.flowers.baseCount, bounds, mulberry32(7), config);
const flowerSprites = renderFlowerField(flowerSpecs, textures, flowerLayers, config);
updateFlowerSprites(flowerSprites, flowerSpecs);

overlay.addChild(createVignette(app, config));

const ambient = createAmbientDisplacement(app, config);
world.filters = [ambient.filter];

let elapsed = 0;

app.ticker.add((ticker) => {
  const dtSec = ticker.deltaMS / 1000;
  stepCaustics(caustics, dtSec, config);
  stepAmbientDisplacement(ambient, dtSec, config);
  elapsed += dtSec;
  for (const spec of flowerSpecs) stepFlowerSpec(spec, dtSec, elapsed, bounds, config);
  updateFlowerSprites(flowerSprites, flowerSpecs);
});
