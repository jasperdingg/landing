// Generates the top-down goldfish textures into public/fish/ (kept separate
// from public/flowers/ so the flora manifest never picks them up).
// Body and tail are separate so the tail can wag at runtime.
// Run: node scripts/make-fish.js
import { createCanvas } from '@napi-rs/canvas';
import { writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const SIZE = 512;
const CX = SIZE / 2;
const outDir = join(dirname(dirname(fileURLToPath(import.meta.url))), 'public', 'fish');
if (!existsSync(outDir)) mkdirSync(outDir, { recursive: true });

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const lerp = (a, b, t) => a + (b - a) * t;

function save(canvas, name) {
  writeFileSync(join(outDir, name), canvas.toBuffer('image/png'));
  console.log('wrote', name);
}

// ---------------------------------------------------------------------- body
// Head at top, peduncle (tail attachment) at bottom. Length ~440px.
{
  const canvas = createCanvas(SIZE, SIZE);
  const ctx = canvas.getContext('2d');
  const rng = mulberry32(90);

  const top = 40; // nose
  const bottom = 470; // peduncle
  const len = bottom - top;
  const halfW = 92; // widest half-width (at the shoulders)

  // body outline: nose → right shoulder → right waist → peduncle → mirror back
  const bodyPath = () => {
    ctx.beginPath();
    ctx.moveTo(CX, top);
    ctx.bezierCurveTo(CX + halfW * 0.85, top + len * 0.06, CX + halfW, top + len * 0.3, CX + halfW * 0.92, top + len * 0.42);
    ctx.bezierCurveTo(CX + halfW * 0.78, top + len * 0.62, CX + halfW * 0.4, top + len * 0.82, CX + halfW * 0.18, bottom);
    ctx.lineTo(CX - halfW * 0.18, bottom);
    ctx.bezierCurveTo(CX - halfW * 0.4, top + len * 0.82, CX - halfW * 0.78, top + len * 0.62, CX - halfW * 0.92, top + len * 0.42);
    ctx.bezierCurveTo(CX - halfW, top + len * 0.3, CX - halfW * 0.85, top + len * 0.06, CX, top);
    ctx.closePath();
  };

  // pectoral fins, poking out from the body sides at ~38% length
  // (drawn before the body so their bases tuck under the silhouette,
  // but positioned far enough out that most of each fin stays visible)
  const finY = top + len * 0.36;
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.translate(CX + side * halfW * 0.9, finY);
    ctx.rotate(side * 0.55);
    const g = ctx.createLinearGradient(0, 0, side * 40, 130);
    g.addColorStop(0, 'rgba(228,146,58,0.9)');
    g.addColorStop(1, 'rgba(245,196,120,0.12)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(side * 86, 46, side * 52, 132);
    ctx.quadraticCurveTo(side * 8, 96, 0, 0);
    ctx.closePath();
    ctx.fill();
    // fin rays
    ctx.strokeStyle = 'rgba(190,110,35,0.4)';
    ctx.lineWidth = 1.6;
    for (const t of [0.3, 0.55, 0.8]) {
      ctx.beginPath();
      ctx.moveTo(0, 4);
      ctx.quadraticCurveTo(side * 86 * t, 46 * t + 8, side * 52 * t, 132 * t);
      ctx.stroke();
    }
    ctx.restore();
  }

  // base: cream-white with lateral rounding (dark edges)
  bodyPath();
  const base = ctx.createLinearGradient(CX - halfW, 0, CX + halfW, 0);
  base.addColorStop(0, '#c9b8a0');
  base.addColorStop(0.28, '#f3ead8');
  base.addColorStop(0.5, '#fdf8ec');
  base.addColorStop(0.72, '#f3ead8');
  base.addColorStop(1, '#c9b8a0');
  ctx.fillStyle = base;
  ctx.fill();

  // calico gold patches, clipped to the body
  ctx.save();
  bodyPath();
  ctx.clip();
  const patches = [
    { x: CX - 20, y: top + len * 0.1, r: 95 },   // head saddle
    { x: CX + 48, y: top + len * 0.4, r: 78 },
    { x: CX - 52, y: top + len * 0.58, r: 62 },
    { x: CX + 18, y: top + len * 0.85, r: 55 },
  ];
  for (const p of patches) {
    const jx = p.x + (rng() - 0.5) * 18;
    const jy = p.y + (rng() - 0.5) * 18;
    const g = ctx.createRadialGradient(jx, jy, p.r * 0.15, jx, jy, p.r);
    g.addColorStop(0, 'rgba(233,140,44,0.98)');
    g.addColorStop(0.72, 'rgba(226,132,40,0.9)');
    g.addColorStop(1, 'rgba(226,132,40,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(jx, jy, p.r, 0, Math.PI * 2);
    ctx.fill();
  }
  // deeper orange mottling inside patches
  for (let i = 0; i < 7; i++) {
    const p = patches[Math.floor(rng() * patches.length)];
    const a = rng() * Math.PI * 2;
    const rr = rng() * p.r * 0.5;
    const x = p.x + Math.cos(a) * rr;
    const y = p.y + Math.sin(a) * rr;
    const r = lerp(10, 26, rng());
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, 'rgba(196,96,22,0.5)');
    g.addColorStop(1, 'rgba(196,96,22,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // dorsal midline + dorsal fin streak
  ctx.strokeStyle = 'rgba(150,78,24,0.5)';
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.moveTo(CX, top + len * 0.08);
  ctx.quadraticCurveTo(CX + 3, top + len * 0.5, CX, bottom - 6);
  ctx.stroke();
  const dorsal = ctx.createLinearGradient(0, top + len * 0.45, 0, top + len * 0.8);
  dorsal.addColorStop(0, 'rgba(205,110,30,0.55)');
  dorsal.addColorStop(1, 'rgba(205,110,30,0.08)');
  ctx.fillStyle = dorsal;
  ctx.beginPath();
  ctx.ellipse(CX, top + len * 0.62, 9, len * 0.19, 0, 0, Math.PI * 2);
  ctx.fill();

  // scale hint: faint arc rows over the back half
  ctx.strokeStyle = 'rgba(160,110,60,0.14)';
  ctx.lineWidth = 1.2;
  for (let row = 0; row < 7; row++) {
    const y = top + len * (0.34 + row * 0.085);
    const w = halfW * (1 - Math.abs(row - 2) * 0.09) * 0.8;
    for (let k = -2; k <= 2; k++) {
      ctx.beginPath();
      ctx.arc(CX + k * w * 0.32, y, w * 0.18, Math.PI * 0.15, Math.PI * 0.85);
      ctx.stroke();
    }
  }

  // top-left sheen
  const sheen = ctx.createRadialGradient(CX - 50, top + len * 0.2, 0, CX - 50, top + len * 0.2, 240);
  sheen.addColorStop(0, 'rgba(255,255,255,0.22)');
  sheen.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, SIZE, SIZE);
  ctx.restore();

  // eyes: small dark dots at the head sides
  for (const side of [-1, 1]) {
    const ex = CX + side * halfW * 0.62;
    const ey = top + len * 0.13;
    ctx.fillStyle = 'rgba(30,22,14,0.95)';
    ctx.beginPath();
    ctx.arc(ex, ey, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.beginPath();
    ctx.arc(ex - 2, ey - 2, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // soft outline
  bodyPath();
  ctx.strokeStyle = 'rgba(120,70,25,0.45)';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  save(canvas, 'goldfish-body.png');
}

// ---------------------------------------------------------------------- tail
// Attach point at top-centre; forked, flowy caudal fin flowing downward.
{
  const canvas = createCanvas(SIZE, SIZE);
  const ctx = canvas.getContext('2d');

  const ax = CX; // attach x
  const ay = 30; // attach y
  const tailLen = 300;

  const lobe = (side) => {
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.bezierCurveTo(
      ax + side * 30, ay + tailLen * 0.25,
      ax + side * 150, ay + tailLen * 0.55,
      ax + side * 120, ay + tailLen,
    );
    ctx.bezierCurveTo(
      ax + side * 60, ay + tailLen * 0.86,
      ax + side * 16, ay + tailLen * 0.6,
      ax, ay + tailLen * 0.52,
    );
    ctx.closePath();
  };

  for (const side of [-1, 1]) {
    const g = ctx.createLinearGradient(0, ay, 0, ay + tailLen);
    g.addColorStop(0, 'rgba(230,140,45,0.95)');
    g.addColorStop(0.5, 'rgba(240,170,80,0.7)');
    g.addColorStop(1, 'rgba(250,205,130,0.18)');
    ctx.fillStyle = g;
    lobe(side);
    ctx.fill();

    // rays
    ctx.strokeStyle = 'rgba(185,100,30,0.35)';
    ctx.lineWidth = 1.6;
    for (const t of [0.25, 0.45, 0.65, 0.85]) {
      ctx.beginPath();
      ctx.moveTo(ax, ay + 6);
      ctx.bezierCurveTo(
        ax + side * 30 * t, ay + tailLen * 0.25,
        ax + side * 150 * t, ay + tailLen * 0.55,
        ax + side * 120 * t, ay + tailLen * (0.95 - 0.1 * (1 - t)),
      );
      ctx.stroke();
    }
  }

  // centre notch shading where the fork meets
  const notch = ctx.createLinearGradient(0, ay, 0, ay + tailLen * 0.5);
  notch.addColorStop(0, 'rgba(160,85,25,0.4)');
  notch.addColorStop(1, 'rgba(160,85,25,0)');
  ctx.fillStyle = notch;
  ctx.beginPath();
  ctx.moveTo(ax - 26, ay);
  ctx.lineTo(ax + 26, ay);
  ctx.lineTo(ax, ay + tailLen * 0.5);
  ctx.closePath();
  ctx.fill();

  save(canvas, 'goldfish-tail.png');
}
