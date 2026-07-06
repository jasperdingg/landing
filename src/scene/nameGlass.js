import { Sprite, Texture } from 'pixi.js';

// The name as liquid glass: translucent aqua-white letters with a specular
// top-light, a fine bright edge, and a deep-water shadow. The sprite lives
// inside `world`, so the ambient wobble and cursor ripples flow through the
// letters — the type genuinely behaves like glass on water.
export function createGlassName(text, fontPx) {
  const font = `italic 700 ${fontPx}px 'Cormorant Garamond', Georgia, serif`;
  const measure = document.createElement('canvas').getContext('2d');
  measure.font = font;
  const textW = Math.ceil(measure.measureText(text).width);
  const pad = Math.ceil(fontPx * 0.55);
  const W = textW + pad * 2;
  const H = Math.ceil(fontPx * 1.55) + pad;
  const ty = H / 2;

  // glyph layer: glass body + specular + edge (kept separate so the
  // specular band can be clipped to the letterforms only)
  const glyphs = document.createElement('canvas');
  glyphs.width = W;
  glyphs.height = H;
  const g = glyphs.getContext('2d');
  g.font = font;
  g.textBaseline = 'middle';

  const body = g.createLinearGradient(0, ty - fontPx * 0.55, 0, ty + fontPx * 0.55);
  body.addColorStop(0, 'rgba(249, 254, 252, 0.96)');
  body.addColorStop(0.45, 'rgba(206, 240, 228, 0.68)');
  body.addColorStop(1, 'rgba(148, 204, 190, 0.4)');
  g.fillStyle = body;
  g.fillText(text, pad, ty);

  g.globalCompositeOperation = 'source-atop';
  const spec = g.createLinearGradient(0, ty - fontPx * 0.52, 0, ty - fontPx * 0.02);
  spec.addColorStop(0, 'rgba(255,255,255,0.7)');
  spec.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = spec;
  g.fillRect(0, 0, W, H);
  g.globalCompositeOperation = 'source-over';

  g.strokeStyle = 'rgba(255, 255, 255, 0.4)';
  g.lineWidth = 1.4;
  g.strokeText(text, pad, ty);

  // final canvas: deep-water shadow underneath, glass glyphs on top
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d');
  ctx.font = font;
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(1, 22, 14, 0.92)';
  ctx.shadowBlur = 20;
  ctx.shadowOffsetY = 7;
  ctx.fillStyle = 'rgba(2, 28, 18, 0.6)';
  ctx.fillText(text, pad, ty);
  ctx.shadowColor = 'transparent';
  ctx.drawImage(glyphs, 0, 0);

  return new Sprite(Texture.from(c));
}
