import { Container, Sprite, Texture } from 'pixi.js';

// The name as 3D glass type: bulbous rounded letters rendered with a real
// bevel pipeline — translucent tinted interior, bright top-inner bevel,
// dark bottom-inner shading, round specular hotspots, a fine bright edge
// and a pooled shadow. A backdrop-blur filter frosts the pond through the
// translucent letter bodies, and the sprite lives inside the displaced
// world so ripples bend the glass.

function textMask(text, font, W, H, tx, ty) {
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d');
  ctx.font = font;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(text, tx, ty);
  return c;
}

// band = mask minus (mask shifted by dx,dy): a contour-hugging edge strip
function band(mask, dx, dy) {
  const c = document.createElement('canvas');
  c.width = mask.width;
  c.height = mask.height;
  const ctx = c.getContext('2d');
  ctx.drawImage(mask, 0, 0);
  ctx.globalCompositeOperation = 'destination-out';
  ctx.drawImage(mask, dx, dy);
  return c;
}

export function createGlassName(text, displayFontPx) {
  // render at 2x and scale the sprite down: crisp bevels, smooth curves
  const fontPx = displayFontPx * 2;
  const font = `800 ${fontPx}px 'Baloo 2', 'Arial Rounded MT Bold', 'Segoe UI', sans-serif`;
  const measure = document.createElement('canvas').getContext('2d');
  measure.font = font;
  const textW = Math.ceil(measure.measureText(text).width);
  const pad = Math.ceil(fontPx * 0.5);
  const W = textW + pad * 2;
  const H = Math.ceil(fontPx * 1.6) + pad;
  const tx = pad;
  const ty = H / 2;
  const t = Math.max(3, fontPx * 0.09); // bevel thickness

  const mask = textMask(text, font, W, H, tx, ty);

  // glyph layer: everything here is clipped back to the letterforms at the end
  const glyphs = document.createElement('canvas');
  glyphs.width = W;
  glyphs.height = H;
  const g = glyphs.getContext('2d');

  // 1) translucent glass interior — cool aqua, denser toward the bottom
  g.drawImage(mask, 0, 0);
  g.globalCompositeOperation = 'source-in';
  const body = g.createLinearGradient(0, ty - fontPx * 0.6, 0, ty + fontPx * 0.6);
  body.addColorStop(0, 'rgba(214, 244, 234, 0.44)');
  body.addColorStop(0.55, 'rgba(148, 205, 194, 0.52)');
  body.addColorStop(1, 'rgba(82, 142, 134, 0.66)');
  g.fillStyle = body;
  g.fillRect(0, 0, W, H);
  g.globalCompositeOperation = 'source-over';

  // 2) dark bottom-inner shading (glass thickness gathering light)
  g.filter = `blur(${t * 0.7}px)`;
  g.globalAlpha = 0.78;
  g.drawImage(tint(band(mask, 0, -t), '#06291f'), 0, 0);
  // 3) broad soft top light entering the glass
  g.globalAlpha = 0.4;
  g.filter = `blur(${t * 1.6}px)`;
  g.drawImage(tint(band(mask, 0, t * 2.4), '#ffffff'), 0, 0);
  // 4) crisp top-inner bevel highlight
  g.globalAlpha = 0.95;
  g.filter = `blur(${Math.max(1, t * 0.35)}px)`;
  g.drawImage(tint(band(mask, 0, t), '#ffffff'), 0, 0);
  // 5) side accent (light also grazes the left of each stroke)
  g.globalAlpha = 0.35;
  g.filter = `blur(${t * 0.6}px)`;
  g.drawImage(tint(band(mask, t * 0.9, 0), '#ffffff'), 0, 0);
  g.filter = 'none';
  g.globalAlpha = 1;

  // clip everything back to the letterforms
  g.globalCompositeOperation = 'destination-in';
  g.drawImage(mask, 0, 0);
  g.globalCompositeOperation = 'source-over';

  // final assembly: pooled shadow beneath, glyphs, fine bright edge
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H + Math.ceil(fontPx * 0.16);
  const ctx = c.getContext('2d');
  ctx.save();
  ctx.filter = `blur(${fontPx * 0.09}px)`;
  ctx.globalAlpha = 0.55;
  ctx.drawImage(tint(mask, '#01140d'), 0, fontPx * 0.1);
  ctx.restore();
  ctx.drawImage(glyphs, 0, 0);
  ctx.font = font;
  ctx.textBaseline = 'middle';
  ctx.strokeStyle = 'rgba(240, 255, 250, 0.6)';
  ctx.lineWidth = Math.max(1.6, fontPx * 0.014);
  ctx.strokeText(text, tx, ty);

  const sprite = new Sprite(Texture.from(c));
  sprite.scale.set(0.5); // 2x supersample → display size

  // living light: hotspots + a soft streak on their own layer, masked by the
  // letterforms at runtime, so the shine can MOVE across the glass in
  // response to the cursor (Apple-glass tilt behaviour)
  const glintCanvas = document.createElement('canvas');
  glintCanvas.width = W;
  glintCanvas.height = H;
  const gl = glintCanvas.getContext('2d');
  const hotspots = 6;
  for (let i = 0; i < hotspots; i++) {
    const hx = tx + ((i + 0.5) / hotspots) * textW + ((i % 2) - 0.5) * fontPx * 0.14;
    const hy = ty - fontPx * (0.22 + (i % 3) * 0.06);
    const hr = fontPx * (0.1 + (i % 2) * 0.05);
    const hs = gl.createRadialGradient(hx, hy, 0, hx, hy, hr);
    hs.addColorStop(0, 'rgba(255,255,255,0.95)');
    hs.addColorStop(0.55, 'rgba(255,255,255,0.35)');
    hs.addColorStop(1, 'rgba(255,255,255,0)');
    gl.fillStyle = hs;
    gl.beginPath();
    gl.ellipse(hx, hy, hr * 1.5, hr, -0.35, 0, Math.PI * 2);
    gl.fill();
  }
  // soft diagonal light band across the whole word
  const bandG = gl.createLinearGradient(0, 0, W * 0.45, H * 1.1);
  bandG.addColorStop(0, 'rgba(255,255,255,0)');
  bandG.addColorStop(0.46, 'rgba(255,255,255,0)');
  bandG.addColorStop(0.53, 'rgba(255,255,255,0.28)');
  bandG.addColorStop(0.6, 'rgba(255,255,255,0)');
  bandG.addColorStop(1, 'rgba(255,255,255,0)');
  gl.fillStyle = bandG;
  gl.fillRect(0, 0, W, H);

  const glint = new Sprite(Texture.from(glintCanvas));
  glint.scale.set(0.5);
  const glintMask = new Sprite(Texture.from(mask));
  glintMask.scale.set(0.5);
  glint.mask = glintMask;

  const container = new Container();
  container.addChild(sprite);
  container.addChild(glintMask);
  container.addChild(glint);
  return { container, glint, width: W / 2, height: H / 2 };
}

// paint a mask-shaped canvas in a solid colour
function tint(maskCanvas, color) {
  const c = document.createElement('canvas');
  c.width = maskCanvas.width;
  c.height = maskCanvas.height;
  const ctx = c.getContext('2d');
  ctx.drawImage(maskCanvas, 0, 0);
  ctx.globalCompositeOperation = 'source-in';
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, c.width, c.height);
  return c;
}
