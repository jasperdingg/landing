// Generates stylized-but-detailed transparent-PNG flowers into public/flowers/.
// Layered petals with gradients, veins, highlights and natural irregularity so
// they read closer to real flowers. Drop real photos over the same filenames to swap.
// Run: node scripts/make-flowers.js
import { createCanvas } from '@napi-rs/canvas';
import { writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const SIZE = 640;
const C = SIZE / 2;
const outDir = join(dirname(dirname(fileURLToPath(import.meta.url))), 'public', 'flowers');
if (!existsSync(outDir)) mkdirSync(outDir, { recursive: true });

// deterministic rng so builds are reproducible
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// A single petal drawn in local space: base at origin, tip at (0,-length).
function petal(ctx, length, width, stops, opts = {}) {
  const { veinColor, veinAlpha = 0.28, notch = 0, highlight = 0, edge, edgeAlpha = 0.5 } = opts;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.bezierCurveTo(width, -length * 0.28, width * 0.75, -length * 0.82, 0, -length);
  ctx.bezierCurveTo(-width * 0.75, -length * 0.82, -width, -length * 0.28, 0, 0);
  ctx.closePath();

  const g = ctx.createLinearGradient(0, 0, 0, -length);
  for (const [o, c] of stops) g.addColorStop(o, c);
  ctx.fillStyle = g;
  ctx.fill();

  if (edge) {
    ctx.strokeStyle = edge;
    ctx.lineWidth = 1.5;
    ctx.globalAlpha = edgeAlpha;
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  if (notch > 0) {
    // carve a small V notch at the tip (cosmos-like)
    ctx.save();
    ctx.globalCompositeOperation = 'destination-out';
    ctx.beginPath();
    ctx.moveTo(-width * 0.28, -length);
    ctx.lineTo(0, -length * (1 - notch));
    ctx.lineTo(width * 0.28, -length);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  if (veinColor) {
    ctx.strokeStyle = veinColor;
    ctx.lineWidth = 1.1;
    ctx.globalAlpha = veinAlpha;
    for (const s of [-0.55, -0.25, 0, 0.25, 0.55]) {
      ctx.beginPath();
      ctx.moveTo(0, -length * 0.06);
      ctx.quadraticCurveTo(width * s * 0.6, -length * 0.5, width * s * 0.25, -length * 0.92);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  if (highlight > 0) {
    ctx.globalAlpha = highlight;
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath();
    ctx.ellipse(0, -length * 0.52, width * 0.1, length * 0.24, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
}

function ring(ctx, rng, count, angleOffset, length, width, stops, opts = {}) {
  for (let i = 0; i < count; i++) {
    ctx.save();
    ctx.translate(C, C);
    const jitterA = (rng() - 0.5) * (Math.PI / count) * 0.5;
    ctx.rotate(angleOffset + (i / count) * Math.PI * 2 + jitterA);
    const jl = length * (0.9 + rng() * 0.2);
    const jw = width * (0.9 + rng() * 0.2);
    petal(ctx, jl, jw, stops, opts);
    ctx.restore();
  }
}

function center(ctx, r, inner, outer, stipple, stippleColor, stampen) {
  // soft ambient occlusion where petals meet
  const ao = ctx.createRadialGradient(C, C, r * 0.6, C, C, r * 1.9);
  ao.addColorStop(0, 'rgba(0,0,0,0.18)');
  ao.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = ao;
  ctx.beginPath();
  ctx.arc(C, C, r * 1.9, 0, Math.PI * 2);
  ctx.fill();

  // domed disc
  const g = ctx.createRadialGradient(C - r * 0.35, C - r * 0.35, r * 0.1, C, C, r * 1.05);
  g.addColorStop(0, inner);
  g.addColorStop(1, outer);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(C, C, r, 0, Math.PI * 2);
  ctx.fill();

  // stipple/stamen texture (golden-angle spiral)
  ctx.fillStyle = stippleColor;
  for (let i = 0; i < stipple; i++) {
    const a = i * 2.399963;
    const rr = r * 0.92 * Math.sqrt(i / stipple);
    ctx.globalAlpha = 0.55;
    ctx.beginPath();
    ctx.arc(C + Math.cos(a) * rr, C + Math.sin(a) * rr, r * 0.045, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // a few stamens poking out around the rim
  if (stampen) {
    ctx.strokeStyle = stampen.color;
    ctx.lineWidth = 2;
    for (let i = 0; i < stampen.count; i++) {
      const a = (i / stampen.count) * Math.PI * 2;
      const x1 = C + Math.cos(a) * r * 0.95;
      const y1 = C + Math.sin(a) * r * 0.95;
      const x2 = C + Math.cos(a) * (r + stampen.len);
      const y2 = C + Math.sin(a) * (r + stampen.len);
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
      ctx.fillStyle = stampen.tip;
      ctx.beginPath();
      ctx.arc(x2, y2, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // top-left highlight on the dome
  const hl = ctx.createRadialGradient(C - r * 0.4, C - r * 0.4, 0, C - r * 0.4, C - r * 0.4, r * 0.7);
  hl.addColorStop(0, 'rgba(255,255,255,0.5)');
  hl.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = hl;
  ctx.beginPath();
  ctx.arc(C, C, r, 0, Math.PI * 2);
  ctx.fill();
}

function save(canvas, name) {
  writeFileSync(join(outDir, name), canvas.toBuffer('image/png'));
  console.log('wrote', name);
}

// 1) White daisy — two rings of slender white petals, domed golden center
{
  const canvas = createCanvas(SIZE, SIZE);
  const ctx = canvas.getContext('2d');
  const rng = mulberry32(101);
  ring(ctx, rng, 20, 0.06, 236, 44, [
    [0, '#b7c6de'], [0.4, '#e9f0fb'], [1, '#ffffff'],
  ], { veinColor: 'rgba(140,158,190,1)', veinAlpha: 0.12, edge: 'rgba(120,140,175,1)', edgeAlpha: 0.35 });
  ring(ctx, rng, 17, 0.24, 218, 42, [
    [0, '#c8d4e8'], [0.45, '#f2f6fe'], [1, '#ffffff'],
  ], { veinColor: 'rgba(140,158,190,1)', veinAlpha: 0.1, edge: 'rgba(120,140,175,1)', edgeAlpha: 0.3 });
  center(ctx, 76, '#ffe27a', '#dd9209', 150, '#b3720a',
    { count: 40, len: 6, color: '#e0a417', tip: '#a86a0a' });
  save(canvas, 'daisy-white.png');
}

// 2) Pink cosmos — 8 broad notched petals, yellow center
{
  const canvas = createCanvas(SIZE, SIZE);
  const ctx = canvas.getContext('2d');
  const rng = mulberry32(202);
  ring(ctx, rng, 8, 0, 258, 74, [
    [0, '#c41f6e'], [0.45, '#ef5f9c'], [1, '#ffc9e0'],
  ], { veinColor: 'rgba(150,20,80,1)', veinAlpha: 0.3, notch: 0.12, highlight: 0.16 });
  center(ctx, 52, '#ffe487', '#dd9a10', 90, '#b07a0a',
    { count: 22, len: 7, color: '#e6b21f', tip: '#7a5106' });
  save(canvas, 'cosmos-pink.png');
}

// 3) Yellow calendula — three dense rings of pointed petals, amber center
{
  const canvas = createCanvas(SIZE, SIZE);
  const ctx = canvas.getContext('2d');
  const rng = mulberry32(303);
  ring(ctx, rng, 26, 0, 246, 30, [
    [0, '#d97400'], [0.5, '#f6a015'], [1, '#ffd23c'],
  ], { veinColor: 'rgba(180,95,0,1)', highlight: 0.12 });
  ring(ctx, rng, 22, Math.PI / 22, 202, 28, [
    [0, '#e78407'], [0.5, '#fbb01e'], [1, '#ffdf5f'],
  ], { veinColor: 'rgba(180,95,0,1)', highlight: 0.12 });
  ring(ctx, rng, 16, Math.PI / 16, 150, 26, [
    [0, '#f0980e'], [0.5, '#ffc231'], [1, '#ffe98a'],
  ], { veinColor: 'rgba(180,95,0,1)', highlight: 0.14 });
  center(ctx, 58, '#c9760a', '#5f2f03', 160, '#4a2402', null);
  save(canvas, 'calendula-yellow.png');
}
