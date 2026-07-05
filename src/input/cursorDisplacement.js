import { Sprite, Texture, DisplacementFilter } from 'pixi.js';
import { rippleRadius, rippleAlpha } from './ripples.js';

export function createCursorDisplacement(app, cfg) {
  const scaleDown = 2;
  const w = Math.max(1, Math.ceil(app.screen.width / scaleDown));
  const h = Math.max(1, Math.ceil(app.screen.height / scaleDown));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = 'rgb(128,128,128)';
  ctx.fillRect(0, 0, w, h);

  const texture = Texture.from(canvas);
  const sprite = new Sprite(texture);
  sprite.width = app.screen.width;
  sprite.height = app.screen.height;
  sprite.renderable = false;
  app.stage.addChild(sprite);

  const filter = new DisplacementFilter({ sprite, scale: cfg.ripples.cursorScale });
  return { sprite, filter, canvas, ctx, texture, scaleDown, _wasEmpty: false };
}

export function drawCursorDisplacement(sys, ripples, cfg) {
  if (ripples.length === 0 && sys._wasEmpty) return;
  const { ctx, canvas, texture, scaleDown: s } = sys;
  ctx.fillStyle = 'rgb(128,128,128)';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  for (const r of ripples) {
    const radius = rippleRadius(r, cfg) / s;
    const th = cfg.ripples.ring.thickness / s;
    const alpha = rippleAlpha(r, cfg);
    if (alpha <= 0 || radius <= 0) continue;
    const x = r.x / s;
    const y = r.y / s;
    const inner = Math.max(0, radius - th);
    const grad = ctx.createRadialGradient(x, y, inner, x, y, radius + th);
    grad.addColorStop(0, 'rgba(128,128,128,0)');
    grad.addColorStop(0.5, `rgba(255,255,255,${0.5 * alpha})`);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, radius + th, 0, Math.PI * 2);
    ctx.fill();
  }
  texture.source.update();
  sys._wasEmpty = ripples.length === 0;
}
