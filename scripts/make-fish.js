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

  const top = 38; // nose
  const bottom = 470; // peduncle
  const len = bottom - top;
  const halfW = 96; // widest half-width (at the shoulders)

  // body outline: blunt rounded head → shoulders → smooth taper → peduncle
  const bodyPath = () => {
    ctx.beginPath();
    ctx.moveTo(CX, top);
    ctx.bezierCurveTo(CX + halfW * 0.72, top + len * 0.02, CX + halfW * 1.0, top + len * 0.22, CX + halfW * 0.96, top + len * 0.4);
    ctx.bezierCurveTo(CX + halfW * 0.86, top + len * 0.6, CX + halfW * 0.44, top + len * 0.82, CX + halfW * 0.16, bottom);
    ctx.lineTo(CX - halfW * 0.16, bottom);
    ctx.bezierCurveTo(CX - halfW * 0.44, top + len * 0.82, CX - halfW * 0.86, top + len * 0.6, CX - halfW * 0.96, top + len * 0.4);
    ctx.bezierCurveTo(CX - halfW * 1.0, top + len * 0.22, CX - halfW * 0.72, top + len * 0.02, CX, top);
    ctx.closePath();
  };

  // pectoral fins at ~36% length — translucent, rayed, swept back
  const drawSideFin = (side, y, size, sweep) => {
    ctx.save();
    ctx.translate(CX + side * halfW * 0.9, y);
    ctx.rotate(side * sweep);
    const g = ctx.createLinearGradient(0, 0, side * 40 * size, 130 * size);
    g.addColorStop(0, 'rgba(226,140,52,0.92)');
    g.addColorStop(0.6, 'rgba(240,180,100,0.5)');
    g.addColorStop(1, 'rgba(248,205,135,0.08)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(side * 86 * size, 46 * size, side * 52 * size, 132 * size);
    ctx.quadraticCurveTo(side * 8 * size, 96 * size, 0, 0);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(185,100,30,0.4)';
    ctx.lineWidth = 1.5;
    for (const t of [0.25, 0.45, 0.65, 0.85]) {
      ctx.beginPath();
      ctx.moveTo(0, 3);
      ctx.quadraticCurveTo(side * 86 * size * t, 46 * size * t + 6, side * 52 * size * t, 132 * size * t);
      ctx.stroke();
    }
    ctx.restore();
  };
  drawSideFin(-1, top + len * 0.36, 1, 0.55);
  drawSideFin(1, top + len * 0.36, 1, 0.55);
  // smaller pelvic fins at ~66% length
  drawSideFin(-1, top + len * 0.66, 0.55, 0.8);
  drawSideFin(1, top + len * 0.66, 0.55, 0.8);

  // base: cream-white, rounded by lateral shading
  bodyPath();
  const base = ctx.createLinearGradient(CX - halfW, 0, CX + halfW, 0);
  base.addColorStop(0, '#b6a48a');
  base.addColorStop(0.18, '#e8dcc4');
  base.addColorStop(0.5, '#fbf5e7');
  base.addColorStop(0.82, '#e8dcc4');
  base.addColorStop(1, '#b6a48a');
  ctx.fillStyle = base;
  ctx.fill();

  ctx.save();
  bodyPath();
  ctx.clip();

  // organic calico patches: each patch is a cluster of overlapping soft blobs
  const patchCluster = (cx, cy, R, tone) => {
    const blobs = 4 + Math.floor(rng() * 3);
    for (let i = 0; i < blobs; i++) {
      const a = rng() * Math.PI * 2;
      const rr = rng() * R * 0.55;
      const x = cx + Math.cos(a) * rr;
      const y = cy + Math.sin(a) * rr * 1.4; // stretched along the body
      const r = R * lerp(0.4, 0.75, rng());
      const g = ctx.createRadialGradient(x, y, r * 0.5, x, y, r);
      g.addColorStop(0, tone);
      g.addColorStop(1, tone.replace(/[\d.]+\)$/, '0)'));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  };
  patchCluster(CX - 26, top + len * 0.12, 78, 'rgba(232,138,40,0.95)');
  patchCluster(CX + 50, top + len * 0.38, 66, 'rgba(228,128,34,0.95)');
  patchCluster(CX - 48, top + len * 0.58, 56, 'rgba(236,146,48,0.95)');
  patchCluster(CX + 16, top + len * 0.84, 48, 'rgba(228,132,38,0.95)');
  // a deeper red-orange accent on the head saddle
  patchCluster(CX - 12, top + len * 0.16, 40, 'rgba(198,86,20,0.6)');

  // gill covers: curved arcs behind the head
  ctx.strokeStyle = 'rgba(140,80,30,0.4)';
  ctx.lineWidth = 2.2;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(CX + side * halfW * 0.3, top + len * 0.13, halfW * 0.52, side === 1 ? -0.5 : Math.PI - 1.0, side === 1 ? 1.0 : Math.PI + 0.5);
    ctx.stroke();
  }

  // dorsal midline + dorsal fin ridge along the rear half
  ctx.strokeStyle = 'rgba(150,78,24,0.5)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(CX, top + len * 0.07);
  ctx.quadraticCurveTo(CX + 2, top + len * 0.5, CX, bottom - 6);
  ctx.stroke();
  const dorsal = ctx.createLinearGradient(0, top + len * 0.42, 0, top + len * 0.88);
  dorsal.addColorStop(0, 'rgba(205,108,28,0.6)');
  dorsal.addColorStop(1, 'rgba(205,108,28,0.06)');
  ctx.fillStyle = dorsal;
  ctx.beginPath();
  ctx.moveTo(CX, top + len * 0.42);
  ctx.quadraticCurveTo(CX + 13, top + len * 0.62, CX + 3, top + len * 0.88);
  ctx.lineTo(CX - 3, top + len * 0.88);
  ctx.quadraticCurveTo(CX - 13, top + len * 0.62, CX, top + len * 0.42);
  ctx.closePath();
  ctx.fill();
  // dorsal fin rays
  ctx.strokeStyle = 'rgba(150,78,24,0.35)';
  ctx.lineWidth = 1.2;
  for (const t of [0.5, 0.6, 0.7, 0.8]) {
    ctx.beginPath();
    ctx.moveTo(CX, top + len * t);
    ctx.lineTo(CX + (t < 0.7 ? 9 : 5), top + len * (t + 0.05));
    ctx.stroke();
  }

  // fine scale rows over the mid-body
  ctx.strokeStyle = 'rgba(150,105,55,0.12)';
  ctx.lineWidth = 1;
  for (let row = 0; row < 11; row++) {
    const y = top + len * (0.26 + row * 0.058);
    const rowHalf = halfW * (1 - Math.abs(row - 4) * 0.055) * 0.82;
    const n = 7;
    for (let k = 0; k < n; k++) {
      const x = CX + (k / (n - 1) - 0.5) * 2 * rowHalf * 0.85;
      ctx.beginPath();
      ctx.arc(x, y, 13, Math.PI * 0.15, Math.PI * 0.85);
      ctx.stroke();
    }
  }

  // top-left sheen + a soft spine highlight for wet gloss
  const sheen = ctx.createRadialGradient(CX - 52, top + len * 0.2, 0, CX - 52, top + len * 0.2, 250);
  sheen.addColorStop(0, 'rgba(255,255,255,0.24)');
  sheen.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, SIZE, SIZE);
  const gloss = ctx.createLinearGradient(CX - 18, 0, CX + 26, 0);
  gloss.addColorStop(0, 'rgba(255,255,255,0)');
  gloss.addColorStop(0.5, 'rgba(255,255,255,0.16)');
  gloss.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = gloss;
  ctx.fillRect(CX - 20, top, 48, len);

  // edge darkening for body roundness
  const rim = ctx.createLinearGradient(CX - halfW, 0, CX + halfW, 0);
  rim.addColorStop(0, 'rgba(60,35,15,0.28)');
  rim.addColorStop(0.12, 'rgba(60,35,15,0)');
  rim.addColorStop(0.88, 'rgba(60,35,15,0)');
  rim.addColorStop(1, 'rgba(60,35,15,0.28)');
  ctx.fillStyle = rim;
  ctx.fillRect(0, 0, SIZE, SIZE);

  ctx.restore();

  // eyes: dark, slightly proud of the head sides, with catchlight
  for (const side of [-1, 1]) {
    const ex = CX + side * halfW * 0.6;
    const ey = top + len * 0.11;
    ctx.fillStyle = 'rgba(40,28,16,0.55)';
    ctx.beginPath();
    ctx.arc(ex, ey, 9.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(22,15,8,0.95)';
    ctx.beginPath();
    ctx.arc(ex, ey, 6.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.beginPath();
    ctx.arc(ex - 2, ey - 2, 2, 0, Math.PI * 2);
    ctx.fill();
  }

  // soft outline
  bodyPath();
  ctx.strokeStyle = 'rgba(115,66,22,0.5)';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  save(canvas, 'goldfish-body.png');
}

// ---------------------------------------------------------------------- tail
// Attach point at top-centre; layered, flowing forked caudal fin.
{
  const canvas = createCanvas(SIZE, SIZE);
  const ctx = canvas.getContext('2d');

  const ax = CX;
  const ay = 26;
  const tailLen = 330;

  const lobe = (side, lenScale, spread) => {
    const L = tailLen * lenScale;
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.bezierCurveTo(
      ax + side * 26, ay + L * 0.22,
      ax + side * 150 * spread, ay + L * 0.5,
      ax + side * 128 * spread, ay + L * 0.92,
    );
    // wavy outer tip edge
    ctx.bezierCurveTo(
      ax + side * 108 * spread, ay + L * 1.02,
      ax + side * 88 * spread, ay + L * 0.9,
      ax + side * 70 * spread, ay + L * 0.98,
    );
    ctx.bezierCurveTo(
      ax + side * 40 * spread, ay + L * 0.8,
      ax + side * 14, ay + L * 0.55,
      ax, ay + L * 0.5,
    );
    ctx.closePath();
  };

  const paintLobe = (side, lenScale, spread, aTop, aTip) => {
    const g = ctx.createLinearGradient(0, ay, 0, ay + tailLen * lenScale);
    g.addColorStop(0, `rgba(225,132,42,${aTop})`);
    g.addColorStop(0.5, `rgba(238,168,80,${aTop * 0.75})`);
    g.addColorStop(1, `rgba(250,208,135,${aTip})`);
    ctx.fillStyle = g;
    lobe(side, lenScale, spread);
    ctx.fill();
    ctx.strokeStyle = `rgba(180,95,28,${aTop * 0.4})`;
    ctx.lineWidth = 1.5;
    for (const t of [0.25, 0.45, 0.65, 0.85]) {
      ctx.beginPath();
      ctx.moveTo(ax, ay + 5);
      ctx.bezierCurveTo(
        ax + side * 26 * t, ay + tailLen * lenScale * 0.25,
        ax + side * 150 * spread * t, ay + tailLen * lenScale * 0.52,
        ax + side * 118 * spread * t, ay + tailLen * lenScale * (0.94 - 0.08 * (1 - t)),
      );
      ctx.stroke();
    }
  };

  // back layer: longer, wider, fainter — gives the tail flowing depth
  paintLobe(-1, 1.0, 1.06, 0.55, 0.06);
  paintLobe(1, 1.0, 1.06, 0.55, 0.06);
  // front layer: shorter, more opaque
  paintLobe(-1, 0.8, 0.82, 0.95, 0.16);
  paintLobe(1, 0.8, 0.82, 0.95, 0.16);

  // membrane joining the fork near the peduncle
  const memb = ctx.createLinearGradient(0, ay, 0, ay + tailLen * 0.42);
  memb.addColorStop(0, 'rgba(215,120,36,0.85)');
  memb.addColorStop(1, 'rgba(238,168,80,0.1)');
  ctx.fillStyle = memb;
  ctx.beginPath();
  ctx.moveTo(ax - 24, ay);
  ctx.lineTo(ax + 24, ay);
  ctx.quadraticCurveTo(ax + 10, ay + tailLen * 0.3, ax, ay + tailLen * 0.42);
  ctx.quadraticCurveTo(ax - 10, ay + tailLen * 0.3, ax - 24, ay);
  ctx.closePath();
  ctx.fill();

  save(canvas, 'goldfish-tail.png');
}
