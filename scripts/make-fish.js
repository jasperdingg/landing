// Generates top-down koi textures into public/fish/ (kept separate from
// public/flowers/ so the flora manifest never picks them up).
// Two variants: 'goldfish' (white + gold-orange kohaku) and 'shubunkin'
// (pearl white + blue-gray patches + black speckles). Body and tail are
// separate so the tail can wag at runtime.
// Run: node scripts/make-fish.js
import { createCanvas } from '@napi-rs/canvas';
import { writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const LOGICAL = 512; // drawing coordinate space
const OUT = 768; // output resolution (supersampled for on-screen detail)
const CX = LOGICAL / 2;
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

function makeCanvas() {
  const canvas = createCanvas(OUT, OUT);
  const ctx = canvas.getContext('2d');
  ctx.scale(OUT / LOGICAL, OUT / LOGICAL);
  return { canvas, ctx };
}

function save(canvas, name) {
  writeFileSync(join(outDir, name), canvas.toBuffer('image/png'));
  console.log('wrote', name);
}

// Irregular organic patch: smooth closed blob with jittered radius,
// solid core, darker rim and inner mottling — crisp-edged like real koi.
function koiPatch(ctx, rng, cx, cy, R, stretchY, fill, rim, mottle) {
  const pts = [];
  const n = 9 + Math.floor(rng() * 3);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const r = R * lerp(0.62, 1.0, rng());
    pts.push({ x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r * stretchY });
  }
  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    const p = pts[i];
    const q = pts[(i + 1) % n];
    const mx = (p.x + q.x) / 2;
    const my = (p.y + q.y) / 2;
    if (i === 0) ctx.moveTo(mx, my);
    else ctx.quadraticCurveTo(p.x, p.y, mx, my);
    if (i === n - 1) ctx.quadraticCurveTo(q.x, q.y, (q.x + pts[0].x) / 2, (q.y + pts[0].y) / 2);
  }
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = rim;
  ctx.lineWidth = 2;
  ctx.globalAlpha = 0.55;
  ctx.stroke();
  ctx.globalAlpha = 1;
  // inner mottling for depth
  for (let i = 0; i < 6; i++) {
    const a = rng() * Math.PI * 2;
    const rr = rng() * R * 0.5;
    const x = cx + Math.cos(a) * rr;
    const y = cy + Math.sin(a) * rr * stretchY;
    const r = R * lerp(0.1, 0.24, rng());
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, mottle);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
}

function speckles(ctx, rng, count, area, color) {
  ctx.fillStyle = color;
  for (let i = 0; i < count; i++) {
    const x = area.x + rng() * area.w;
    const y = area.y + rng() * area.h;
    const r = lerp(1.5, 5, rng());
    ctx.globalAlpha = lerp(0.4, 0.85, rng());
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

// ---------------------------------------------------------------------- body

function drawBody(seed, pal) {
  const { canvas, ctx } = makeCanvas();
  const rng = mulberry32(seed);

  const top = 36;
  const bottom = 472;
  const len = bottom - top;
  const halfW = 98;

  const bodyPath = () => {
    ctx.beginPath();
    ctx.moveTo(CX, top);
    ctx.bezierCurveTo(CX + halfW * 0.74, top + len * 0.02, CX + halfW * 1.0, top + len * 0.22, CX + halfW * 0.96, top + len * 0.4);
    ctx.bezierCurveTo(CX + halfW * 0.86, top + len * 0.6, CX + halfW * 0.44, top + len * 0.82, CX + halfW * 0.15, bottom);
    ctx.lineTo(CX - halfW * 0.15, bottom);
    ctx.bezierCurveTo(CX - halfW * 0.44, top + len * 0.82, CX - halfW * 0.86, top + len * 0.6, CX - halfW * 0.96, top + len * 0.4);
    ctx.bezierCurveTo(CX - halfW * 1.0, top + len * 0.22, CX - halfW * 0.74, top + len * 0.02, CX, top);
    ctx.closePath();
  };

  // side fins (pectoral large, pelvic small), rayed and translucent
  const sideFin = (side, y, size, sweep) => {
    ctx.save();
    ctx.translate(CX + side * halfW * 0.9, y);
    ctx.rotate(side * sweep);
    const g = ctx.createLinearGradient(0, 0, side * 40 * size, 132 * size);
    g.addColorStop(0, pal.finBase);
    g.addColorStop(0.65, pal.finMid);
    g.addColorStop(1, pal.finTip);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(side * 88 * size, 44 * size, side * 56 * size, 134 * size);
    // scalloped fin edge
    ctx.quadraticCurveTo(side * 40 * size, 118 * size, side * 30 * size, 126 * size);
    ctx.quadraticCurveTo(side * 14 * size, 100 * size, 0, 0);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = pal.finRay;
    ctx.lineWidth = 1.4;
    for (const t of [0.2, 0.38, 0.56, 0.74, 0.9]) {
      ctx.beginPath();
      ctx.moveTo(0, 3);
      ctx.quadraticCurveTo(side * 88 * size * t, 44 * size * t + 6, side * 56 * size * t, 134 * size * t);
      ctx.stroke();
    }
    ctx.restore();
  };
  sideFin(-1, top + len * 0.35, 1, 0.55);
  sideFin(1, top + len * 0.35, 1, 0.55);
  sideFin(-1, top + len * 0.66, 0.52, 0.85);
  sideFin(1, top + len * 0.66, 0.52, 0.85);

  // base body with lateral rounding
  bodyPath();
  const base = ctx.createLinearGradient(CX - halfW, 0, CX + halfW, 0);
  base.addColorStop(0, pal.edge);
  base.addColorStop(0.18, pal.baseDim);
  base.addColorStop(0.5, pal.baseLight);
  base.addColorStop(0.82, pal.baseDim);
  base.addColorStop(1, pal.edge);
  ctx.fillStyle = base;
  ctx.fill();

  ctx.save();
  bodyPath();
  ctx.clip();

  // pattern: crisp koi patches along the back
  for (const p of pal.patches) {
    koiPatch(ctx, rng, CX + p.dx, top + len * p.t, p.r, 1.35, p.fill, p.rim, p.mottle);
  }
  if (pal.speckleColor) {
    speckles(ctx, rng, 44, { x: CX - halfW * 0.8, y: top + len * 0.08, w: halfW * 1.6, h: len * 0.84 }, pal.speckleColor);
  }

  // gill covers
  ctx.strokeStyle = pal.line;
  ctx.lineWidth = 2.2;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(CX + side * halfW * 0.3, top + len * 0.125, halfW * 0.5, side === 1 ? -0.5 : Math.PI - 1.0, side === 1 ? 1.0 : Math.PI + 0.5);
    ctx.stroke();
  }
  // snout: nostril dots + mouth hint
  ctx.fillStyle = pal.line;
  ctx.globalAlpha = 0.6;
  ctx.beginPath();
  ctx.arc(CX - 9, top + len * 0.035, 2.2, 0, Math.PI * 2);
  ctx.arc(CX + 9, top + len * 0.035, 2.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 0.45;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(CX, top + 2, 12, Math.PI * 0.25, Math.PI * 0.75);
  ctx.stroke();
  ctx.globalAlpha = 1;

  // dorsal midline + rear dorsal fin with rays
  ctx.strokeStyle = pal.line;
  ctx.lineWidth = 2.6;
  ctx.globalAlpha = 0.55;
  ctx.beginPath();
  ctx.moveTo(CX, top + len * 0.07);
  ctx.quadraticCurveTo(CX + 2, top + len * 0.5, CX, bottom - 6);
  ctx.stroke();
  ctx.globalAlpha = 1;
  const dorsal = ctx.createLinearGradient(0, top + len * 0.42, 0, top + len * 0.88);
  dorsal.addColorStop(0, pal.dorsal);
  dorsal.addColorStop(1, pal.dorsalFade);
  ctx.fillStyle = dorsal;
  ctx.beginPath();
  ctx.moveTo(CX, top + len * 0.42);
  ctx.quadraticCurveTo(CX + 14, top + len * 0.62, CX + 3, top + len * 0.88);
  ctx.lineTo(CX - 3, top + len * 0.88);
  ctx.quadraticCurveTo(CX - 14, top + len * 0.62, CX, top + len * 0.42);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = pal.line;
  ctx.lineWidth = 1.1;
  ctx.globalAlpha = 0.4;
  for (const t of [0.48, 0.57, 0.66, 0.75, 0.83]) {
    ctx.beginPath();
    ctx.moveTo(CX, top + len * t);
    ctx.lineTo(CX + (t < 0.7 ? 10 : 6), top + len * (t + 0.045));
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  // detailed scale lattice: staggered overlapping arcs
  ctx.strokeStyle = pal.scale;
  ctx.lineWidth = 1;
  const rows = 16;
  for (let row = 0; row < rows; row++) {
    const t = 0.2 + (row / rows) * 0.72;
    const y = top + len * t;
    const rowHalf = halfW * Math.sin(Math.PI * Math.min(0.95, 0.25 + t * 0.75)) * 0.88;
    const scaleR = 11;
    const cols = Math.max(3, Math.floor((rowHalf * 2) / (scaleR * 1.35)));
    for (let k = 0; k < cols; k++) {
      const x = CX - rowHalf + (k + (row % 2 ? 0.5 : 0)) * ((rowHalf * 2) / cols) + scaleR * 0.6;
      ctx.globalAlpha = 0.16;
      ctx.beginPath();
      ctx.arc(x, y, scaleR, Math.PI * 0.12, Math.PI * 0.88);
      ctx.stroke();
      // per-scale glint
      ctx.globalAlpha = 0.07;
      ctx.beginPath();
      ctx.arc(x, y - 2.5, scaleR * 0.6, Math.PI * 0.2, Math.PI * 0.8);
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;

  // lateral line: faint dotted curve down each flank
  ctx.fillStyle = pal.line;
  for (const side of [-1, 1]) {
    for (let i = 0; i < 14; i++) {
      const t = 0.24 + (i / 14) * 0.66;
      const w = halfW * Math.sin(Math.PI * Math.min(0.95, 0.25 + t * 0.75)) * 0.55;
      ctx.globalAlpha = 0.18;
      ctx.beginPath();
      ctx.arc(CX + side * w, top + len * t, 1.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;

  // wet gloss: spine highlight + top-left sheen
  const sheen = ctx.createRadialGradient(CX - 52, top + len * 0.2, 0, CX - 52, top + len * 0.2, 250);
  sheen.addColorStop(0, 'rgba(255,255,255,0.26)');
  sheen.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, LOGICAL, LOGICAL);
  const gloss = ctx.createLinearGradient(CX - 18, 0, CX + 26, 0);
  gloss.addColorStop(0, 'rgba(255,255,255,0)');
  gloss.addColorStop(0.5, 'rgba(255,255,255,0.18)');
  gloss.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = gloss;
  ctx.fillRect(CX - 20, top, 48, len);

  // body-roundness edge shading
  const rim = ctx.createLinearGradient(CX - halfW, 0, CX + halfW, 0);
  rim.addColorStop(0, pal.shade);
  rim.addColorStop(0.14, 'rgba(0,0,0,0)');
  rim.addColorStop(0.86, 'rgba(0,0,0,0)');
  rim.addColorStop(1, pal.shade);
  ctx.fillStyle = rim;
  ctx.fillRect(0, 0, LOGICAL, LOGICAL);

  ctx.restore();

  // eyes with orbital ring + catchlight
  for (const side of [-1, 1]) {
    const ex = CX + side * halfW * 0.6;
    const ey = top + len * 0.105;
    ctx.fillStyle = 'rgba(45,32,18,0.45)';
    ctx.beginPath();
    ctx.arc(ex, ey, 10.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(90,70,40,0.9)';
    ctx.beginPath();
    ctx.arc(ex, ey, 7.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(18,12,6,0.98)';
    ctx.beginPath();
    ctx.arc(ex, ey, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath();
    ctx.arc(ex - 1.8, ey - 1.8, 1.8, 0, Math.PI * 2);
    ctx.fill();
  }

  bodyPath();
  ctx.strokeStyle = pal.outline;
  ctx.lineWidth = 2.4;
  ctx.stroke();

  return canvas;
}

// ---------------------------------------------------------------------- tail

function drawTail(seed, pal) {
  const { canvas, ctx } = makeCanvas();
  const rng = mulberry32(seed);
  const ax = CX;
  const ay = 24;
  const tailLen = 340;

  const lobe = (side, lenScale, spread) => {
    const L = tailLen * lenScale;
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.bezierCurveTo(
      ax + side * 26, ay + L * 0.22,
      ax + side * 152 * spread, ay + L * 0.5,
      ax + side * 130 * spread, ay + L * 0.9,
    );
    // ragged, wavy trailing edge
    ctx.bezierCurveTo(ax + side * 116 * spread, ay + L * 1.02, ax + side * 96 * spread, ay + L * 0.88, ax + side * 82 * spread, ay + L * 0.99);
    ctx.bezierCurveTo(ax + side * 66 * spread, ay + L * 0.86, ax + side * 46 * spread, ay + L * 0.94, ax + side * 34 * spread, ay + L * 0.8);
    ctx.bezierCurveTo(ax + side * 14, ay + L * 0.6, ax + side * 8, ay + L * 0.52, ax, ay + L * 0.5);
    ctx.closePath();
  };

  const paint = (side, lenScale, spread, aTop, aTip) => {
    const g = ctx.createLinearGradient(0, ay, 0, ay + tailLen * lenScale);
    g.addColorStop(0, pal.tailBase.replace('A)', `${aTop})`));
    g.addColorStop(0.5, pal.tailMid.replace('A)', `${aTop * 0.72})`));
    g.addColorStop(1, pal.tailTip.replace('A)', `${aTip})`));
    ctx.fillStyle = g;
    lobe(side, lenScale, spread);
    ctx.fill();
    ctx.strokeStyle = pal.tailRay;
    ctx.lineWidth = 1.4;
    for (const t of [0.18, 0.34, 0.5, 0.66, 0.82, 0.95]) {
      ctx.globalAlpha = 0.4 * aTop;
      ctx.beginPath();
      ctx.moveTo(ax, ay + 5);
      ctx.bezierCurveTo(
        ax + side * 26 * t, ay + tailLen * lenScale * 0.25,
        ax + side * 152 * spread * t, ay + tailLen * lenScale * 0.52,
        ax + side * 122 * spread * t, ay + tailLen * lenScale * (0.92 - 0.06 * (1 - t)),
      );
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  };

  paint(-1, 1.0, 1.08, 0.5, 0.05);
  paint(1, 1.0, 1.08, 0.5, 0.05);
  paint(-1, 0.8, 0.84, 0.95, 0.14);
  paint(1, 0.8, 0.84, 0.95, 0.14);

  // fork membrane
  const memb = ctx.createLinearGradient(0, ay, 0, ay + tailLen * 0.42);
  memb.addColorStop(0, pal.tailBase.replace('A)', '0.85)'));
  memb.addColorStop(1, pal.tailMid.replace('A)', '0.08)'));
  ctx.fillStyle = memb;
  ctx.beginPath();
  ctx.moveTo(ax - 24, ay);
  ctx.lineTo(ax + 24, ay);
  ctx.quadraticCurveTo(ax + 10, ay + tailLen * 0.3, ax, ay + tailLen * 0.42);
  ctx.quadraticCurveTo(ax - 10, ay + tailLen * 0.3, ax - 24, ay);
  ctx.closePath();
  ctx.fill();

  // subtle speckle on the tail for the shubunkin
  if (pal.tailSpeckle) {
    speckles(ctx, rng, 16, { x: ax - 130, y: ay + 40, w: 260, h: tailLen * 0.7 }, pal.tailSpeckle);
  }

  return canvas;
}

// ------------------------------------------------------------------ generate

const GOLD = {
  edge: '#b09a7c', baseDim: '#e9dcc2', baseLight: '#fcf6e8',
  patches: [
    { dx: -24, t: 0.1, r: 74, fill: 'rgba(230,132,36,0.97)', rim: 'rgba(170,86,18,1)', mottle: 'rgba(196,96,22,0.55)' },
    { dx: 46, t: 0.36, r: 62, fill: 'rgba(226,124,30,0.97)', rim: 'rgba(165,80,16,1)', mottle: 'rgba(190,92,20,0.5)' },
    { dx: -44, t: 0.58, r: 54, fill: 'rgba(234,140,44,0.97)', rim: 'rgba(172,88,20,1)', mottle: 'rgba(198,100,26,0.5)' },
    { dx: 14, t: 0.82, r: 46, fill: 'rgba(228,130,36,0.97)', rim: 'rgba(168,84,18,1)', mottle: 'rgba(192,94,22,0.5)' },
  ],
  speckleColor: null,
  line: 'rgba(140,80,30,1)',
  scale: 'rgba(150,105,55,1)',
  dorsal: 'rgba(205,108,28,0.6)', dorsalFade: 'rgba(205,108,28,0.06)',
  shade: 'rgba(60,35,15,0.3)',
  outline: 'rgba(115,66,22,0.55)',
  finBase: 'rgba(226,140,52,0.92)', finMid: 'rgba(240,180,100,0.5)', finTip: 'rgba(248,205,135,0.08)', finRay: 'rgba(185,100,30,0.4)',
  tailBase: 'rgba(225,132,42,A)', tailMid: 'rgba(238,168,80,A)', tailTip: 'rgba(250,208,135,A)', tailRay: 'rgba(180,95,28,1)',
  tailSpeckle: null,
};

const SHUBUNKIN = {
  edge: '#93a0ab', baseDim: '#dfe6ea', baseLight: '#f8fbfd',
  patches: [
    { dx: 30, t: 0.12, r: 62, fill: 'rgba(96,120,150,0.85)', rim: 'rgba(58,76,102,1)', mottle: 'rgba(64,84,112,0.55)' },
    { dx: -40, t: 0.4, r: 58, fill: 'rgba(108,130,158,0.8)', rim: 'rgba(64,82,108,1)', mottle: 'rgba(70,90,118,0.5)' },
    { dx: 34, t: 0.66, r: 50, fill: 'rgba(90,112,142,0.82)', rim: 'rgba(54,72,98,1)', mottle: 'rgba(60,80,108,0.5)' },
    // one warm crown spot so it still reads as a pond goldfish cousin
    { dx: -8, t: 0.07, r: 34, fill: 'rgba(214,110,52,0.9)', rim: 'rgba(150,70,26,1)', mottle: 'rgba(180,88,34,0.5)' },
  ],
  speckleColor: 'rgba(30,32,40,1)',
  line: 'rgba(70,80,95,1)',
  scale: 'rgba(90,105,125,1)',
  dorsal: 'rgba(96,116,142,0.55)', dorsalFade: 'rgba(96,116,142,0.05)',
  shade: 'rgba(20,30,45,0.3)',
  outline: 'rgba(60,72,90,0.55)',
  finBase: 'rgba(150,170,190,0.85)', finMid: 'rgba(190,205,220,0.45)', finTip: 'rgba(225,235,245,0.06)', finRay: 'rgba(95,115,140,0.45)',
  tailBase: 'rgba(150,170,192,A)', tailMid: 'rgba(190,206,222,A)', tailTip: 'rgba(228,238,248,A)', tailRay: 'rgba(100,120,145,1)',
  tailSpeckle: 'rgba(30,32,40,0.8)',
};

// Benigoi: solid deep-crimson koi — tone-on-tone patches for texture,
// darker red fins, pale belly edges showing at the flanks.
const BENIGOI = {
  edge: '#6e1f16', baseDim: '#a83426', baseLight: '#c8402c',
  patches: [
    { dx: -22, t: 0.14, r: 64, fill: 'rgba(150,34,22,0.75)', rim: 'rgba(105,22,14,1)', mottle: 'rgba(120,26,16,0.55)' },
    { dx: 40, t: 0.42, r: 56, fill: 'rgba(158,38,24,0.7)', rim: 'rgba(110,24,15,1)', mottle: 'rgba(126,28,18,0.5)' },
    { dx: -30, t: 0.68, r: 48, fill: 'rgba(146,32,20,0.72)', rim: 'rgba(102,22,13,1)', mottle: 'rgba(118,26,16,0.5)' },
  ],
  speckleColor: null,
  line: 'rgba(80,18,12,1)',
  scale: 'rgba(255,180,160,1)',
  dorsal: 'rgba(120,26,16,0.6)', dorsalFade: 'rgba(120,26,16,0.06)',
  shade: 'rgba(40,8,5,0.35)',
  outline: 'rgba(70,16,10,0.6)',
  finBase: 'rgba(170,50,34,0.9)', finMid: 'rgba(200,90,66,0.45)', finTip: 'rgba(225,130,100,0.08)', finRay: 'rgba(110,28,18,0.45)',
  tailBase: 'rgba(175,52,34,A)', tailMid: 'rgba(205,95,68,A)', tailTip: 'rgba(235,150,115,A)', tailRay: 'rgba(115,30,18,1)',
  tailSpeckle: null,
};

// Karasu: the black koi — charcoal body with tone-on-tone sumi patches,
// smoke-dark fins, a faint steel scale glint. Swims deep, reads as shadow.
const KARASU = {
  edge: '#14181a', baseDim: '#242c2e', baseLight: '#39454a',
  patches: [
    { dx: -24, t: 0.12, r: 68, fill: 'rgba(16,20,22,0.8)', rim: 'rgba(8,10,12,1)', mottle: 'rgba(12,15,17,0.55)' },
    { dx: 42, t: 0.4, r: 58, fill: 'rgba(18,23,25,0.75)', rim: 'rgba(9,11,13,1)', mottle: 'rgba(13,16,18,0.5)' },
    { dx: -34, t: 0.66, r: 50, fill: 'rgba(15,19,21,0.78)', rim: 'rgba(7,9,11,1)', mottle: 'rgba(11,14,16,0.5)' },
  ],
  speckleColor: null,
  line: 'rgba(10,12,14,1)',
  scale: 'rgba(120,140,145,1)',
  dorsal: 'rgba(18,22,24,0.6)', dorsalFade: 'rgba(18,22,24,0.06)',
  shade: 'rgba(0,0,0,0.4)',
  outline: 'rgba(5,8,10,0.6)',
  finBase: 'rgba(40,50,54,0.9)', finMid: 'rgba(60,74,78,0.45)', finTip: 'rgba(90,108,112,0.08)', finRay: 'rgba(15,20,22,0.5)',
  tailBase: 'rgba(42,52,56,A)', tailMid: 'rgba(62,76,80,A)', tailTip: 'rgba(96,114,118,A)', tailRay: 'rgba(16,22,24,1)',
  tailSpeckle: null,
};

// Midnight: a deep indigo koi — blue-black body with steel-blue scale
// glint, the second of the deep shoal.
const MIDNIGHT = {
  edge: '#0e1424', baseDim: '#1c2842', baseLight: '#31466c',
  patches: [
    { dx: -24, t: 0.12, r: 68, fill: 'rgba(20,30,54,0.8)', rim: 'rgba(10,16,30,1)', mottle: 'rgba(14,22,40,0.55)' },
    { dx: 42, t: 0.4, r: 58, fill: 'rgba(24,34,58,0.75)', rim: 'rgba(12,18,34,1)', mottle: 'rgba(16,24,44,0.5)' },
    { dx: -34, t: 0.66, r: 50, fill: 'rgba(18,28,50,0.78)', rim: 'rgba(9,15,28,1)', mottle: 'rgba(13,20,38,0.5)' },
  ],
  speckleColor: null,
  line: 'rgba(8,14,26,1)',
  scale: 'rgba(120,150,190,1)',
  dorsal: 'rgba(20,30,54,0.6)', dorsalFade: 'rgba(20,30,54,0.06)',
  shade: 'rgba(0,0,4,0.4)',
  outline: 'rgba(6,10,20,0.6)',
  finBase: 'rgba(44,60,92,0.9)', finMid: 'rgba(66,86,124,0.45)', finTip: 'rgba(100,124,164,0.08)', finRay: 'rgba(16,24,44,0.5)',
  tailBase: 'rgba(46,62,96,A)', tailMid: 'rgba(68,88,128,A)', tailTip: 'rgba(104,130,170,A)', tailRay: 'rgba(18,26,46,1)',
  tailSpeckle: null,
};

// Umbra: a dark bronze chagoi — muted warm brown body, tan scale glint,
// the third of the deep shoal.
const UMBRA = {
  edge: '#1c1408', baseDim: '#332612', baseLight: '#544122',
  patches: [
    { dx: -24, t: 0.12, r: 68, fill: 'rgba(48,34,14,0.8)', rim: 'rgba(28,20,8,1)', mottle: 'rgba(36,26,12,0.55)' },
    { dx: 42, t: 0.4, r: 58, fill: 'rgba(52,38,16,0.75)', rim: 'rgba(30,22,9,1)', mottle: 'rgba(40,28,13,0.5)' },
    { dx: -34, t: 0.66, r: 50, fill: 'rgba(46,32,13,0.78)', rim: 'rgba(26,18,7,1)', mottle: 'rgba(34,24,11,0.5)' },
  ],
  speckleColor: null,
  line: 'rgba(24,16,6,1)',
  scale: 'rgba(150,120,70,1)',
  dorsal: 'rgba(48,34,14,0.6)', dorsalFade: 'rgba(48,34,14,0.06)',
  shade: 'rgba(6,3,0,0.4)',
  outline: 'rgba(18,12,5,0.6)',
  finBase: 'rgba(74,58,30,0.9)', finMid: 'rgba(102,82,46,0.45)', finTip: 'rgba(134,110,68,0.08)', finRay: 'rgba(28,20,9,0.5)',
  tailBase: 'rgba(78,60,32,A)', tailMid: 'rgba(106,84,48,A)', tailTip: 'rgba(138,114,72,A)', tailRay: 'rgba(30,22,10,1)',
  tailSpeckle: null,
};

save(drawBody(90, GOLD), 'goldfish-body.png');
save(drawTail(91, GOLD), 'goldfish-tail.png');
save(drawBody(140, SHUBUNKIN), 'shubunkin-body.png');
save(drawTail(141, SHUBUNKIN), 'shubunkin-tail.png');
save(drawBody(210, BENIGOI), 'benigoi-body.png');
save(drawTail(211, BENIGOI), 'benigoi-tail.png');
save(drawBody(310, KARASU), 'karasu-body.png');
save(drawTail(311, KARASU), 'karasu-tail.png');
save(drawBody(340, MIDNIGHT), 'midnight-body.png');
save(drawTail(341, MIDNIGHT), 'midnight-tail.png');
save(drawBody(370, UMBRA), 'umbra-body.png');
save(drawTail(371, UMBRA), 'umbra-tail.png');
