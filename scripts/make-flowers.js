// Generates pond flora (lily pads + water lilies) as transparent PNGs into
// public/flowers/. Muted twilight palette to sit naturally on the dark
// emerald pond. Drop real photos over the same filenames to swap.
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

function save(canvas, name) {
  writeFileSync(join(outDir, name), canvas.toBuffer('image/png'));
  console.log('wrote', name);
}

// ---------------------------------------------------------------- lily pads

function drawLilyPad(rng, palette) {
  const canvas = createCanvas(SIZE, SIZE);
  const ctx = canvas.getContext('2d');
  const R = SIZE * 0.465;

  // Organic edge with a classic V-notch (stem slit).
  const notchAngle = rng() * Math.PI * 2;
  const notchHalf = ((16 + rng() * 10) * Math.PI) / 180;
  const p1 = rng() * Math.PI * 2;
  const p2 = rng() * Math.PI * 2;
  const steps = 140;

  const padPath = () => {
    ctx.beginPath();
    ctx.moveTo(C, C);
    for (let i = 0; i <= steps; i++) {
      const a = notchAngle + notchHalf + (i / steps) * (Math.PI * 2 - 2 * notchHalf);
      const wobble = 1 + 0.028 * Math.sin(a * 6 + p1) + 0.016 * Math.sin(a * 13 + p2);
      const r = R * wobble;
      ctx.lineTo(C + Math.cos(a) * r, C + Math.sin(a) * r);
    }
    ctx.closePath();
  };

  // Base fill: lighter around the stem point, deepening toward the rim.
  padPath();
  const g = ctx.createRadialGradient(C, C, R * 0.06, C, C, R);
  g.addColorStop(0, palette.center);
  g.addColorStop(0.55, palette.mid);
  g.addColorStop(1, palette.edge);
  ctx.fillStyle = g;
  ctx.fill();

  // Everything below is clipped to the pad.
  ctx.save();
  padPath();
  ctx.clip();

  // Radial veins (skip the notch wedge), gently curved, forking look via pairs.
  ctx.strokeStyle = palette.vein;
  const veins = 22;
  for (let i = 0; i < veins; i++) {
    const a = notchAngle + notchHalf + ((i + 0.5) / veins) * (Math.PI * 2 - 2 * notchHalf);
    const bend = (rng() - 0.5) * R * 0.22;
    const nx = Math.cos(a + Math.PI / 2);
    const ny = Math.sin(a + Math.PI / 2);
    const ex = C + Math.cos(a) * R * (0.96 + rng() * 0.05);
    const ey = C + Math.sin(a) * R * (0.96 + rng() * 0.05);
    ctx.globalAlpha = 0.16 + rng() * 0.1;
    ctx.lineWidth = 1.4 + rng() * 1.2;
    ctx.beginPath();
    ctx.moveTo(C, C);
    ctx.quadraticCurveTo(
      C + Math.cos(a) * R * 0.5 + nx * bend,
      C + Math.sin(a) * R * 0.5 + ny * bend,
      ex,
      ey,
    );
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  // Mottled blotches for organic texture.
  for (let i = 0; i < 12; i++) {
    const a = rng() * Math.PI * 2;
    const rr = Math.sqrt(rng()) * R * 0.85;
    const x = C + Math.cos(a) * rr;
    const y = C + Math.sin(a) * rr;
    const br = R * (0.08 + rng() * 0.16);
    const blotch = ctx.createRadialGradient(x, y, 0, x, y, br);
    const dark = rng() < 0.65;
    blotch.addColorStop(0, dark ? palette.blotchDark : palette.blotchLight);
    blotch.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = blotch;
    ctx.beginPath();
    ctx.arc(x, y, br, 0, Math.PI * 2);
    ctx.fill();
  }

  // Soft top-left water sheen.
  const sheen = ctx.createRadialGradient(C - R * 0.45, C - R * 0.5, 0, C - R * 0.45, C - R * 0.5, R * 1.1);
  sheen.addColorStop(0, 'rgba(255,255,255,0.10)');
  sheen.addColorStop(0.5, 'rgba(255,255,255,0.03)');
  sheen.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, SIZE, SIZE);

  // Shaded rim: subtle darkening at the outer edge for thickness.
  const rim = ctx.createRadialGradient(C, C, R * 0.82, C, C, R);
  rim.addColorStop(0, 'rgba(0,0,0,0)');
  rim.addColorStop(1, 'rgba(0,10,6,0.35)');
  ctx.fillStyle = rim;
  ctx.fillRect(0, 0, SIZE, SIZE);

  ctx.restore();

  // Crisp-ish edge line.
  padPath();
  ctx.strokeStyle = palette.rim;
  ctx.globalAlpha = 0.5;
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.globalAlpha = 1;

  return canvas;
}

// -------------------------------------------------------------- water lilies

function lilyPetal(ctx, len, w, base, tip, edgeAlpha) {
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.bezierCurveTo(w, -len * 0.32, w * 0.5, -len * 0.82, 0, -len);
  ctx.bezierCurveTo(-w * 0.5, -len * 0.82, -w, -len * 0.32, 0, 0);
  ctx.closePath();
  const g = ctx.createLinearGradient(0, 0, 0, -len);
  g.addColorStop(0, base);
  g.addColorStop(1, tip);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = 'rgba(60,40,50,1)';
  ctx.globalAlpha = edgeAlpha;
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.globalAlpha = 1;
  // centre crease
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(0, -len * 0.1);
  ctx.lineTo(0, -len * 0.85);
  ctx.stroke();
}

function petalRing(ctx, rng, count, angleOffset, len, w, base, tip) {
  for (let i = 0; i < count; i++) {
    ctx.save();
    ctx.translate(C, C);
    ctx.rotate(angleOffset + (i / count) * Math.PI * 2 + (rng() - 0.5) * 0.06);
    const jl = len * (0.94 + rng() * 0.12);
    const jw = w * (0.92 + rng() * 0.16);
    lilyPetal(ctx, jl, jw, base, tip, 0.12);
    ctx.restore();
  }
}

function centerShade(ctx, r, alpha) {
  const g = ctx.createRadialGradient(C, C, 0, C, C, r);
  g.addColorStop(0, `rgba(20,20,25,${alpha})`);
  g.addColorStop(1, 'rgba(20,20,25,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(C, C, r, 0, Math.PI * 2);
  ctx.fill();
}

function stamens(ctx, rng, r) {
  // golden stamen cluster
  const disc = ctx.createRadialGradient(C - r * 0.25, C - r * 0.25, 0, C, C, r);
  disc.addColorStop(0, '#ffdf7e');
  disc.addColorStop(1, '#c88a12');
  ctx.fillStyle = disc;
  ctx.beginPath();
  ctx.arc(C, C, r, 0, Math.PI * 2);
  ctx.fill();
  // radiating filaments
  ctx.strokeStyle = '#a86f08';
  for (let i = 0; i < 42; i++) {
    const a = (i / 42) * Math.PI * 2 + (rng() - 0.5) * 0.1;
    const r0 = r * (0.15 + rng() * 0.2);
    const r1 = r * (0.72 + rng() * 0.26);
    ctx.globalAlpha = 0.5;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(C + Math.cos(a) * r0, C + Math.sin(a) * r0);
    ctx.lineTo(C + Math.cos(a) * r1, C + Math.sin(a) * r1);
    ctx.stroke();
    ctx.globalAlpha = 0.85;
    ctx.fillStyle = '#f5b93c';
    ctx.beginPath();
    ctx.arc(C + Math.cos(a) * r1, C + Math.sin(a) * r1, 2.4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawWaterLily(rng, colors, scale = 0.78) {
  const canvas = createCanvas(SIZE, SIZE);
  const ctx = canvas.getContext('2d');
  const L = C * scale; // bloom radius inside the canvas

  petalRing(ctx, rng, 12, 0, L, L * 0.19, colors.outerBase, colors.outerTip);
  centerShade(ctx, L * 0.62, 0.28);
  petalRing(ctx, rng, 9, Math.PI / 9, L * 0.8, L * 0.18, colors.midBase, colors.midTip);
  centerShade(ctx, L * 0.45, 0.26);
  petalRing(ctx, rng, 7, Math.PI / 5, L * 0.58, L * 0.16, colors.innerBase, colors.innerTip);
  centerShade(ctx, L * 0.3, 0.24);
  petalRing(ctx, rng, 5, Math.PI / 3, L * 0.38, L * 0.14, colors.innerBase, colors.innerTip);
  stamens(ctx, rng, L * 0.16);
  return canvas;
}

// ------------------------------------------------------------------ generate

// Three lily pad variants — deep, olive, and teal greens (muted for twilight).
save(
  drawLilyPad(mulberry32(41), {
    center: '#4d7a44', mid: '#33603a', edge: '#1e4230',
    vein: '#7ba36a', blotchDark: 'rgba(10,40,26,0.5)', blotchLight: 'rgba(150,190,120,0.22)',
    rim: '#0d2d1e',
  }),
  'lilypad-deep.png',
);
save(
  drawLilyPad(mulberry32(42), {
    center: '#6a8a4a', mid: '#4a6e3c', edge: '#2c4b2c',
    vein: '#93b070', blotchDark: 'rgba(30,50,20,0.5)', blotchLight: 'rgba(180,200,130,0.2)',
    rim: '#1a3520',
  }),
  'lilypad-olive.png',
);
save(
  drawLilyPad(mulberry32(43), {
    center: '#48796b', mid: '#2f5c50', edge: '#1b3f38',
    vein: '#79a794', blotchDark: 'rgba(8,38,32,0.5)', blotchLight: 'rgba(140,190,170,0.2)',
    rim: '#0c2b26',
  }),
  'lilypad-teal.png',
);

// Two water lily blooms — cream-white and dusk-pink (drawn smaller than pads).
save(
  drawWaterLily(mulberry32(51), {
    outerBase: '#b9b3a4', outerTip: '#f4f1e6',
    midBase: '#cfc9ba', midTip: '#fbf8ef',
    innerBase: '#ddd8ca', innerTip: '#fffdf5',
  }),
  'waterlily-white.png',
);
save(
  drawWaterLily(mulberry32(52), {
    outerBase: '#a4536e', outerTip: '#e8a8bd',
    midBase: '#b96780', midTip: '#f2bccd',
    innerBase: '#cc7d94', innerTip: '#f9d3de',
  }),
  'waterlily-pink.png',
);
