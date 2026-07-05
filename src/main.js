import { Application, Container } from 'pixi.js';
import { config } from './config.js';
import { createWaterSprite } from './scene/waterLayer.js';
import { createCaustics, stepCaustics } from './scene/caustics.js';
import { createVignette } from './scene/vignette.js';
import { createAmbientDisplacement, stepAmbientDisplacement } from './scene/ambientDisplacement.js';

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

overlay.addChild(createVignette(app, config));

const ambient = createAmbientDisplacement(app, config);
world.filters = [ambient.filter];

app.ticker.add((ticker) => {
  const dtSec = ticker.deltaMS / 1000;
  stepCaustics(caustics, dtSec, config);
  stepAmbientDisplacement(ambient, dtSec, config);
});
