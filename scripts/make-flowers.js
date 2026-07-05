// Generates 3 stylized transparent-PNG flowers into public/flowers/.
// These are vector stand-ins; drop real photos over the same filenames to swap.
// Run: node scripts/make-flowers.js
import { createCanvas } from '@napi-rs/canvas';
import { writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const SIZE = 512;
const C = SIZE / 2;
const outDir = join(dirname(dirname(fileURLToPath(import.meta.url))), 'public', 'flowers');
if (!existsSync(outDir)) mkdirSync(outDir, { recursive: true });

function petalPath(ctx, length, width) {
  // teardrop pointing "up" (−y), base at origin
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(width, -length * 0.55, 0, -length);
  ctx.quadraticCurveTo(-width, -length * 0.55, 0, 0);
  ctx.closePath();
}

function ring(ctx, count, angleOffset, length, width, tipColor, baseColor, edge) {
  for (let i = 0; i < count; i++) {
    ctx.save();
    ctx.translate(C, C);
    ctx.rotate(angleOffset + (i / count) * Math.PI * 2);
    const g = ctx.createLinearGradient(0, 0, 0, -length);
    g.addColorStop(0, baseColor);
    g.addColorStop(1, tipColor);
    ctx.fillStyle = g;
    petalPath(ctx, length, width);
    ctx.fill();
    if (edge) {
      ctx.strokeStyle = edge;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
    ctx.restore();
  }
}

function center(ctx, r, inner, outer, stippleColor, stipple = 90) {
  const g = ctx.createRadialGradient(C - r * 0.3, C - r * 0.3, r * 0.1, C, C, r);
  g.addColorStop(0, inner);
  g.addColorStop(1, outer);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(C, C, r, 0, Math.PI * 2);
  ctx.fill();
  // stipple texture (deterministic spiral)
  ctx.fillStyle = stippleColor;
  for (let i = 0; i < stipple; i++) {
    const a = i * 2.399963; // golden angle
    const rr = r * 0.9 * Math.sqrt(i / stipple);
    ctx.globalAlpha = 0.5;
    ctx.beginPath();
    ctx.arc(C + Math.cos(a) * rr, C + Math.sin(a) * rr, r * 0.05, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function save(canvas, name) {
  writeFileSync(join(outDir, name), canvas.toBuffer('image/png'));
  console.log('wrote', name);
}

// 1) White daisy — many narrow white petals, golden stippled center
{
  const canvas = createCanvas(SIZE, SIZE);
  const ctx = canvas.getContext('2d');
  ring(ctx, 20, 0, 200, 22, '#ffffff', '#e9eefc', 'rgba(190,205,235,0.5)');
  center(ctx, 62, '#ffdb4d', '#e39a08', '#b9760a', 110);
  save(canvas, 'daisy-white.png');
}

// 2) Pink cosmos — 8 broad pink petals, yellow center
{
  const canvas = createCanvas(SIZE, SIZE);
  const ctx = canvas.getContext('2d');
  ring(ctx, 8, 0, 205, 62, '#ffc2dd', '#e83f89', 'rgba(200,40,110,0.35)');
  center(ctx, 46, '#ffe06a', '#e0a012', '#b87d0a', 70);
  save(canvas, 'cosmos-pink.png');
}

// 3) Yellow calendula — two layered rings of yellow-orange petals, amber center
{
  const canvas = createCanvas(SIZE, SIZE);
  const ctx = canvas.getContext('2d');
  ring(ctx, 22, 0, 195, 26, '#ffd23c', '#f39505', 'rgba(200,120,0,0.35)');
  ring(ctx, 18, Math.PI / 18, 150, 24, '#ffe066', '#f7a417', 'rgba(200,120,0,0.3)');
  center(ctx, 50, '#c9760a', '#7c3f04', '#5a2c02', 120);
  save(canvas, 'calendula-yellow.png');
}
