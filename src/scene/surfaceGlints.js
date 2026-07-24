import { Sprite, Texture } from 'pixi.js';
import { rippleRadius, rippleAlpha } from '../input/ripples.js';
import { mulberry32 } from '../util/rng.js';

// Sparkle where wave crests catch the light: short bright dashes riding
// each ripple ring, plus a soft streak along any gust front. Drawn on a
// half-res canvas every frame (same recipe as cursorDisplacement).
export function createSurfaceGlints(app, cfg) {
  const s = 2;
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.ceil(app.screen.width / s));
  canvas.height = Math.max(1, Math.ceil(app.screen.height / s));
  const ctx = canvas.getContext('2d');
  const texture = Texture.from(canvas);
  const sprite = new Sprite(texture);
  sprite.width = app.screen.width;
  sprite.height = app.screen.height;
  sprite.blendMode = 'add';
  sprite.alpha = cfg.glints.alpha;

  function draw(ripples, gusts, elapsed, cfg2) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = cfg2.glints.color;
    ctx.lineCap = 'round';
    const lightA = cfg2.shafts.angle - Math.PI / 2; // light side of each ring
    for (const r of ripples) {
      const rad = rippleRadius(r, cfg2) / s;
      const a = rippleAlpha(r, cfg2);
      if (a <= 0.05 || rad < 4) continue;
      const rng = mulberry32(r.seed);
      const n = 4 + Math.floor(rng() * 4);
      for (let i = 0; i < n; i++) {
        const ang = lightA + (rng() - 0.5) * 2.4;
        const dashLen = (4 + rng() * 9) / s;
        ctx.globalAlpha = a * cfg2.glints.gain * (0.5 + rng() * 0.5);
        ctx.lineWidth = (1.2 + rng() * 1.4) / s;
        const cx = r.x / s + Math.cos(ang) * rad;
        const cy = r.y / s + Math.sin(ang) * rad;
        const tx = -Math.sin(ang);
        const ty = Math.cos(ang);
        ctx.beginPath();
        ctx.moveTo(cx - tx * dashLen, cy - ty * dashLen);
        ctx.lineTo(cx + tx * dashLen, cy + ty * dashLen);
        ctx.stroke();
      }
    }
    // gust shimmer: a broad faint band along each front
    for (const g of gusts) {
      const dist = cfg2.gusts.speed * g.age;
      const fx = g.originX / s + g.dirX * dist / s;
      const fy = g.originY / s + g.dirY * dist / s;
      const fade = Math.sin(Math.min(1, g.age / cfg2.gusts.life) * Math.PI);
      ctx.globalAlpha = 0.10 * fade;
      ctx.lineWidth = cfg2.gusts.width / s;
      ctx.beginPath();
      const px = -g.dirY;
      const py = g.dirX;
      const L = Math.max(canvas.width, canvas.height) * 2;
      ctx.moveTo(fx - px * L, fy - py * L);
      ctx.lineTo(fx + px * L, fy + py * L);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    texture.source.update();
  }
  return { sprite, draw };
}
