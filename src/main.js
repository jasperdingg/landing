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
