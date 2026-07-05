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
