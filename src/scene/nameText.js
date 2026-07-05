import { Sprite, Texture } from 'pixi.js';

// Renders the name to an offscreen canvas and grid-samples the filled pixels
// into points (relative to the text centre) that flora homes can pin to.
export function sampleNamePoints(text, targetWidth, spacing) {
  const measure = document.createElement('canvas').getContext('2d');
  let fontSize = 100;
  measure.font = `700 ${fontSize}px Georgia, 'Times New Roman', serif`;
  const w100 = measure.measureText(text).width;
  fontSize = (fontSize * targetWidth) / w100;

  const pad = spacing * 2;
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(targetWidth + pad * 2);
  canvas.height = Math.ceil(fontSize * 1.5 + pad * 2);
  const ctx = canvas.getContext('2d');
  ctx.font = `700 ${fontSize}px Georgia, 'Times New Roman', serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(text, canvas.width / 2, canvas.height / 2);

  const img = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  const points = [];
  // staggered (hex) grid reads more organically than a square grid
  let rowIndex = 0;
  for (let y = spacing / 2; y < canvas.height; y += spacing * 0.88) {
    const offset = (rowIndex % 2) * spacing * 0.5;
    for (let x = offset + spacing / 2; x < canvas.width; x += spacing) {
      const xi = Math.round(x);
      const yi = Math.round(y);
      const alpha = img[(yi * canvas.width + xi) * 4 + 3];
      if (alpha > 128) {
        points.push({ x: xi - canvas.width / 2, y: yi - canvas.height / 2 });
      }
    }
    rowIndex++;
  }
  return { points, canvas };
}

// The same letterforms as a soft bioluminescent glow in the water — the
// legibility floor while the blossoms are scattered.
export function createNameGlow(nameCanvas, cfg) {
  const pad = cfg.name.glowBlur * 3;
  const c = document.createElement('canvas');
  c.width = nameCanvas.width + pad * 2;
  c.height = nameCanvas.height + pad * 2;
  const ctx = c.getContext('2d');
  ctx.filter = `blur(${cfg.name.glowBlur}px)`;
  ctx.drawImage(nameCanvas, pad, pad);
  ctx.drawImage(nameCanvas, pad, pad); // double pass strengthens the core
  ctx.filter = 'none';
  ctx.globalCompositeOperation = 'source-in';
  ctx.fillStyle = cfg.name.glowColor;
  ctx.fillRect(0, 0, c.width, c.height);

  const sprite = new Sprite(Texture.from(c));
  sprite.anchor.set(0.5);
  sprite.alpha = cfg.name.glowAlpha;
  sprite.blendMode = 'add';
  return sprite;
}
