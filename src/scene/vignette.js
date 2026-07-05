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
  g.addColorStop(1, `rgba(1,14,10,${cfg.vignette.alpha})`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  const sprite = new Sprite(Texture.from(c));
  sprite.width = w;
  sprite.height = h;
  return sprite;
}
