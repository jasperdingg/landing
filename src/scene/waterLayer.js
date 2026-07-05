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
