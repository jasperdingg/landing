import { Sprite, Texture } from 'pixi.js';

// Soft diagonal light shafts over the whole scene — one implied light source
// that visually ties the water, flora and fish together. Static, additive,
// very low alpha; drawn once at the current screen size.
export function createLightShafts(app, cfg) {
  const w = app.screen.width;
  const h = app.screen.height;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');

  ctx.save();
  ctx.translate(w * 0.5, 0);
  ctx.rotate(cfg.shafts.angle);
  const beams = [
    { x: -w * 0.44, bw: w * 0.16, a: 1.0 },
    { x: -w * 0.06, bw: w * 0.09, a: 0.65 },
    { x: w * 0.24, bw: w * 0.2, a: 0.85 },
  ];
  for (const b of beams) {
    const g = ctx.createLinearGradient(b.x, 0, b.x + b.bw, 0);
    g.addColorStop(0, 'rgba(190,255,228,0)');
    g.addColorStop(0.5, `rgba(190,255,228,${0.55 * b.a})`);
    g.addColorStop(1, 'rgba(190,255,228,0)');
    ctx.fillStyle = g;
    ctx.fillRect(b.x, -h, b.bw, h * 3);
  }
  ctx.restore();

  // beams fade with depth (strongest near the top of the screen)
  ctx.globalCompositeOperation = 'destination-in';
  const fade = ctx.createLinearGradient(0, 0, 0, h);
  fade.addColorStop(0, 'rgba(0,0,0,0.95)');
  fade.addColorStop(0.65, 'rgba(0,0,0,0.3)');
  fade.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = fade;
  ctx.fillRect(0, 0, w, h);

  const sprite = new Sprite(Texture.from(c));
  sprite.blendMode = 'add';
  sprite.alpha = cfg.shafts.alpha;
  return sprite;
}
