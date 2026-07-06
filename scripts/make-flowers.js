// Generates pond flora (lily pads + water lilies) as transparent PNGs into
// public/flowers/. Muted twilight palette to sit naturally on the dark
// emerald pond. Every pad is drawn from its own seed with its own shape,
// veins, blemishes and droplets, so no two textures look alike.
// Drop real photos over the same filenames to swap.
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

const lerp = (a, b, t) => a + (b - a) * t;

function save(canvas, name) {
  writeFileSync(join(outDir, name), canvas.toBuffer('image/png'));
  console.log('wrote', name);
}

// hsl helper so pads can share a family but differ in hue/sat/light
function hsl(h, s, l, a = 1) {
  return `hsla(${h.toFixed(1)}, ${(s * 100).toFixed(1)}%, ${(l * 100).toFixed(1)}%, ${a})`;
}

// ---------------------------------------------------------------- lily pads

function drawLilyPad(rng) {
  const canvas = createCanvas(SIZE, SIZE);
  const ctx = canvas.getContext('2d');
  const R = SIZE * lerp(0.44, 0.475, rng());

  // Per-pad character ---------------------------------------------------
  const baseHue = lerp(95, 165, rng());          // yellow-green … teal-green
  const baseSat = lerp(0.28, 0.45, rng());
  const baseLight = lerp(0.26, 0.36, rng());
  const squash = lerp(0.9, 1.0, rng());          // slight oval
  const squashPhi = rng() * Math.PI;
  const notchAngle = rng() * Math.PI * 2;
  const notchHalf = (lerp(10, 26, rng()) * Math.PI) / 180;
  const growCx = C + (rng() - 0.5) * R * 0.14;   // off-centre growth point
  const growCy = C + (rng() - 0.5) * R * 0.14;
  const veins = Math.round(lerp(15, 27, rng()));
  const wob1 = rng() * Math.PI * 2;
  const wob2 = rng() * Math.PI * 2;
  const wobAmp1 = lerp(0.015, 0.04, rng());
  const wobAmp2 = lerp(0.008, 0.028, rng());
  const bites = rng() < 0.55 ? Math.round(lerp(1, 3, rng())) : 0;
  const droplets = rng() < 0.7 ? Math.round(lerp(1, 4, rng())) : 0;
  const browning = rng() < 0.5;

  const padRadius = (a) =>
    R *
    (1 + wobAmp1 * Math.sin(a * 6 + wob1) + wobAmp2 * Math.sin(a * 13 + wob2)) *
    (1 + 0.5 * (squash - 1) * (1 + Math.cos(2 * (a - squashPhi))));

  const steps = 160;
  const padPath = () => {
    ctx.beginPath();
    ctx.moveTo(growCx, growCy);
    for (let i = 0; i <= steps; i++) {
      const a = notchAngle + notchHalf + (i / steps) * (Math.PI * 2 - 2 * notchHalf);
      const r = padRadius(a);
      ctx.lineTo(C + Math.cos(a) * r, C + Math.sin(a) * r);
    }
    ctx.closePath();
  };

  // Base fill: lighter near growth point, deepening toward the rim.
  padPath();
  const g = ctx.createRadialGradient(growCx, growCy, R * 0.05, C, C, R);
  g.addColorStop(0, hsl(baseHue, baseSat, baseLight + 0.14));
  g.addColorStop(0.55, hsl(baseHue + 4, baseSat + 0.04, baseLight));
  g.addColorStop(1, hsl(baseHue + 8, baseSat + 0.06, baseLight - 0.1));
  ctx.fillStyle = g;
  ctx.fill();

  // Clip everything else to the pad.
  ctx.save();
  padPath();
  ctx.clip();

  // Radial veins with occasional forks, from the growth point.
  const veinCol = hsl(baseHue - 6, baseSat + 0.05, baseLight + 0.28);
  ctx.strokeStyle = veinCol;
  for (let i = 0; i < veins; i++) {
    const a = notchAngle + notchHalf + ((i + 0.5) / veins) * (Math.PI * 2 - 2 * notchHalf);
    const bend = (rng() - 0.5) * R * 0.24;
    const nx = Math.cos(a + Math.PI / 2);
    const ny = Math.sin(a + Math.PI / 2);
    const endR = padRadius(a) * lerp(0.9, 1.0, rng());
    const midX = growCx + Math.cos(a) * endR * 0.5 + nx * bend;
    const midY = growCy + Math.sin(a) * endR * 0.5 + ny * bend;
    const ex = C + Math.cos(a) * endR;
    const ey = C + Math.sin(a) * endR;
    ctx.globalAlpha = lerp(0.12, 0.3, rng());
    ctx.lineWidth = lerp(1.1, 2.6, rng());
    ctx.beginPath();
    ctx.moveTo(growCx, growCy);
    ctx.quadraticCurveTo(midX, midY, ex, ey);
    ctx.stroke();
    // fork: a short branch peeling off partway out
    if (rng() < 0.45) {
      const fa = a + (rng() < 0.5 ? 1 : -1) * lerp(0.08, 0.2, rng());
      const f0 = lerp(0.55, 0.75, rng());
      const sx = growCx + Math.cos(a) * endR * f0;
      const sy = growCy + Math.sin(a) * endR * f0;
      ctx.globalAlpha *= 0.8;
      ctx.lineWidth *= 0.7;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(C + Math.cos(fa) * endR * 0.98, C + Math.sin(fa) * endR * 0.98);
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;

  // Mottled blotches for organic texture.
  const blotches = Math.round(lerp(9, 16, rng()));
  for (let i = 0; i < blotches; i++) {
    const a = rng() * Math.PI * 2;
    const rr = Math.sqrt(rng()) * R * 0.85;
    const x = C + Math.cos(a) * rr;
    const y = C + Math.sin(a) * rr;
    const br = R * lerp(0.06, 0.22, rng());
    const dark = rng() < 0.65;
    const blotch = ctx.createRadialGradient(x, y, 0, x, y, br);
    blotch.addColorStop(
      0,
      dark
        ? hsl(baseHue + 10, baseSat, baseLight - 0.13, 0.5)
        : hsl(baseHue - 12, baseSat - 0.05, baseLight + 0.22, 0.22),
    );
    blotch.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = blotch;
    ctx.beginPath();
    ctx.arc(x, y, br, 0, Math.PI * 2);
    ctx.fill();
  }

  // Browning / weathered patch near the rim on some pads.
  if (browning) {
    const a = rng() * Math.PI * 2;
    const x = C + Math.cos(a) * R * 0.78;
    const y = C + Math.sin(a) * R * 0.78;
    const br = R * lerp(0.14, 0.26, rng());
    const patch = ctx.createRadialGradient(x, y, 0, x, y, br);
    patch.addColorStop(0, `hsla(${lerp(35, 55, rng())}, 45%, 32%, ${lerp(0.25, 0.45, rng())})`);
    patch.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = patch;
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

  // Rim thickness shading.
  const rim = ctx.createRadialGradient(C, C, R * 0.82, C, C, R);
  rim.addColorStop(0, 'rgba(0,0,0,0)');
  rim.addColorStop(1, 'rgba(0,10,6,0.35)');
  ctx.fillStyle = rim;
  ctx.fillRect(0, 0, SIZE, SIZE);

  // Water droplets sitting on the pad.
  for (let i = 0; i < droplets; i++) {
    const a = rng() * Math.PI * 2;
    const rr = Math.sqrt(rng()) * R * 0.7;
    const x = C + Math.cos(a) * rr;
    const y = C + Math.sin(a) * rr;
    const dr = lerp(5, 13, rng());
    // shadow under the drop
    ctx.fillStyle = 'rgba(0,15,10,0.28)';
    ctx.beginPath();
    ctx.ellipse(x + dr * 0.18, y + dr * 0.28, dr * 1.02, dr * 0.82, 0, 0, Math.PI * 2);
    ctx.fill();
    // drop body: darker lens with bright spec highlight
    const body = ctx.createRadialGradient(x - dr * 0.3, y - dr * 0.35, dr * 0.1, x, y, dr);
    body.addColorStop(0, 'rgba(235,250,245,0.85)');
    body.addColorStop(0.35, 'rgba(180,215,200,0.35)');
    body.addColorStop(1, 'rgba(30,60,45,0.35)');
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.ellipse(x, y, dr, dr * 0.85, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.beginPath();
    ctx.arc(x - dr * 0.32, y - dr * 0.38, dr * 0.16, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();

  // Edge bites (nibbles/tears) cut out of the rim.
  if (bites) {
    ctx.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < bites; i++) {
      const a = notchAngle + notchHalf + rng() * (Math.PI * 2 - 2 * notchHalf);
      const r = padRadius(a);
      const bx = C + Math.cos(a) * r;
      const by = C + Math.sin(a) * r;
      const br = lerp(7, 20, rng());
      ctx.beginPath();
      ctx.arc(bx, by, br, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  // Crisp-ish edge line.
  padPath();
  ctx.strokeStyle = hsl(baseHue + 8, baseSat + 0.08, baseLight - 0.16);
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
    ctx.rotate(angleOffset + (i / count) * Math.PI * 2 + (rng() - 0.5) * 0.09);
    const jl = len * (0.92 + rng() * 0.16);
    const jw = w * (0.9 + rng() * 0.2);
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
  const disc = ctx.createRadialGradient(C - r * 0.25, C - r * 0.25, 0, C, C, r);
  disc.addColorStop(0, '#ffdf7e');
  disc.addColorStop(1, '#c88a12');
  ctx.fillStyle = disc;
  ctx.beginPath();
  ctx.arc(C, C, r, 0, Math.PI * 2);
  ctx.fill();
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
  const L = C * scale;
  // vary petal counts per bloom so no two lilies match
  const outer = Math.round(lerp(10, 13, rng()));
  const mid = Math.round(lerp(8, 10, rng()));
  const inner = Math.round(lerp(6, 8, rng()));

  petalRing(ctx, rng, outer, rng() * Math.PI, L, L * 0.19, colors.outerBase, colors.outerTip);
  centerShade(ctx, L * 0.62, 0.28);
  petalRing(ctx, rng, mid, rng() * Math.PI, L * 0.8, L * 0.18, colors.midBase, colors.midTip);
  centerShade(ctx, L * 0.45, 0.26);
  petalRing(ctx, rng, inner, rng() * Math.PI, L * 0.58, L * 0.16, colors.innerBase, colors.innerTip);
  centerShade(ctx, L * 0.3, 0.24);
  petalRing(ctx, rng, 5, rng() * Math.PI, L * 0.38, L * 0.14, colors.innerBase, colors.innerTip);
  stamens(ctx, rng, L * 0.16);
  return canvas;
}

// ---------------------------------------------------------------- lotus leaves
// Round (no notch), concentric water rings, dimpled centre, upturned rim.
function drawLotusLeaf(rng) {
  const canvas = createCanvas(SIZE, SIZE);
  const ctx = canvas.getContext('2d');
  const R = SIZE * lerp(0.44, 0.47, rng());
  const hue = lerp(105, 150, rng());
  const sat = lerp(0.3, 0.42, rng());
  const light = lerp(0.27, 0.35, rng());
  const squash = lerp(0.93, 1.0, rng());
  const p1 = rng() * Math.PI * 2;
  const wobAmp = lerp(0.012, 0.026, rng());

  const leafR = (a) => R * (1 + wobAmp * Math.sin(a * 7 + p1)) * (1 + 0.5 * (squash - 1) * (1 + Math.cos(2 * a)));
  const leafPath = () => {
    ctx.beginPath();
    for (let i = 0; i <= 140; i++) {
      const a = (i / 140) * Math.PI * 2;
      const r = leafR(a);
      if (i === 0) ctx.moveTo(C + r, C);
      else ctx.lineTo(C + Math.cos(a) * r, C + Math.sin(a) * r);
    }
    ctx.closePath();
  };

  leafPath();
  const g = ctx.createRadialGradient(C, C, R * 0.04, C, C, R);
  g.addColorStop(0, hsl(hue - 6, sat, light - 0.06));
  g.addColorStop(0.25, hsl(hue, sat, light + 0.1));
  g.addColorStop(0.8, hsl(hue + 4, sat + 0.04, light));
  g.addColorStop(1, hsl(hue + 8, sat + 0.08, light - 0.09));
  ctx.fillStyle = g;
  ctx.fill();

  ctx.save();
  leafPath();
  ctx.clip();

  // full-circle radial veins from the centre
  ctx.strokeStyle = hsl(hue - 8, sat + 0.05, light + 0.26);
  const veins = Math.round(lerp(22, 30, rng()));
  for (let i = 0; i < veins; i++) {
    const a = (i / veins) * Math.PI * 2 + (rng() - 0.5) * 0.06;
    ctx.globalAlpha = lerp(0.1, 0.22, rng());
    ctx.lineWidth = lerp(1, 2, rng());
    ctx.beginPath();
    ctx.moveTo(C, C);
    ctx.quadraticCurveTo(
      C + Math.cos(a + 0.06) * R * 0.5,
      C + Math.sin(a + 0.06) * R * 0.5,
      C + Math.cos(a) * leafR(a) * 0.97,
      C + Math.sin(a) * leafR(a) * 0.97,
    );
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  // concentric water rings
  for (const rr of [0.35, 0.58, 0.78]) {
    ctx.strokeStyle = hsl(hue - 4, sat, light + 0.18, lerp(0.08, 0.16, rng()));
    ctx.lineWidth = lerp(1.5, 3, rng());
    ctx.beginPath();
    ctx.arc(C, C, R * rr * lerp(0.96, 1.04, rng()), 0, Math.PI * 2);
    ctx.stroke();
  }

  // dimpled centre + stem point
  const dimple = ctx.createRadialGradient(C, C, 0, C, C, R * 0.16);
  dimple.addColorStop(0, 'rgba(4, 24, 15, 0.55)');
  dimple.addColorStop(1, 'rgba(4, 24, 15, 0)');
  ctx.fillStyle = dimple;
  ctx.beginPath();
  ctx.arc(C, C, R * 0.16, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = hsl(hue - 10, sat + 0.1, light + 0.3, 0.8);
  ctx.beginPath();
  ctx.arc(C, C, R * 0.025, 0, Math.PI * 2);
  ctx.fill();

  // upturned rim: bright inner ring right before a dark outer band
  const rimIn = ctx.createRadialGradient(C, C, R * 0.86, C, C, R * 0.95);
  rimIn.addColorStop(0, 'rgba(255,255,255,0)');
  rimIn.addColorStop(0.85, hsl(hue - 10, sat, light + 0.24, 0.35));
  rimIn.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = rimIn;
  ctx.fillRect(0, 0, SIZE, SIZE);
  const rimOut = ctx.createRadialGradient(C, C, R * 0.9, C, C, R);
  rimOut.addColorStop(0, 'rgba(0,0,0,0)');
  rimOut.addColorStop(1, 'rgba(0, 12, 7, 0.42)');
  ctx.fillStyle = rimOut;
  ctx.fillRect(0, 0, SIZE, SIZE);

  // sheen
  const sheen = ctx.createRadialGradient(C - R * 0.45, C - R * 0.5, 0, C - R * 0.45, C - R * 0.5, R * 1.1);
  sheen.addColorStop(0, 'rgba(255,255,255,0.09)');
  sheen.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, SIZE, SIZE);
  ctx.restore();

  leafPath();
  ctx.strokeStyle = hsl(hue + 8, sat + 0.08, light - 0.14);
  ctx.globalAlpha = 0.5;
  ctx.lineWidth = 2.2;
  ctx.stroke();
  ctx.globalAlpha = 1;
  return canvas;
}

// ------------------------------------------------------------- water lettuce
// A rosette of ridged spoon-shaped leaves (Pistia), pale velvety green.
function drawWaterLettuce(rng) {
  const canvas = createCanvas(SIZE, SIZE);
  const ctx = canvas.getContext('2d');
  const hue = lerp(95, 120, rng());
  const L = C * 0.82;

  const leaf = (len, wid, base, tip, ridgeCol) => {
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(wid * 0.5, -len * 0.25, wid, -len * 0.7, wid * 0.55, -len * 0.94);
    ctx.quadraticCurveTo(0, -len * 1.04, -wid * 0.55, -len * 0.94);
    ctx.bezierCurveTo(-wid, -len * 0.7, -wid * 0.5, -len * 0.25, 0, 0);
    ctx.closePath();
    const g = ctx.createLinearGradient(0, 0, 0, -len);
    g.addColorStop(0, base);
    g.addColorStop(1, tip);
    ctx.fillStyle = g;
    ctx.fill();
    // lengthwise ridges — the velvety pleats
    ctx.strokeStyle = ridgeCol;
    for (const s of [-0.6, -0.3, 0, 0.3, 0.6]) {
      ctx.globalAlpha = 0.3;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(0, -len * 0.06);
      ctx.quadraticCurveTo(wid * s * 0.85, -len * 0.55, wid * s * 0.5, -len * 0.92);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  };

  const ring = (count, off, len, wid, lightBoost) => {
    for (let i = 0; i < count; i++) {
      ctx.save();
      ctx.translate(C, C);
      ctx.rotate(off + (i / count) * Math.PI * 2 + (rng() - 0.5) * 0.1);
      leaf(
        len * lerp(0.9, 1.1, rng()),
        wid * lerp(0.9, 1.1, rng()),
        hsl(hue, 0.32, 0.3 + lightBoost),
        hsl(hue - 8, 0.38, 0.46 + lightBoost),
        hsl(hue - 12, 0.3, 0.6),
      );
      ctx.restore();
    }
  };

  ring(9, rng() * Math.PI, L, L * 0.34, 0);
  const shade = ctx.createRadialGradient(C, C, 0, C, C, L * 0.55);
  shade.addColorStop(0, 'rgba(8, 25, 14, 0.4)');
  shade.addColorStop(1, 'rgba(8, 25, 14, 0)');
  ctx.fillStyle = shade;
  ctx.beginPath();
  ctx.arc(C, C, L * 0.55, 0, Math.PI * 2);
  ctx.fill();
  ring(7, rng() * Math.PI, L * 0.62, L * 0.26, 0.05);
  const core = ctx.createRadialGradient(C, C, 0, C, C, L * 0.14);
  core.addColorStop(0, hsl(hue - 5, 0.4, 0.55));
  core.addColorStop(1, hsl(hue, 0.35, 0.32, 0));
  ctx.fillStyle = core;
  ctx.beginPath();
  ctx.arc(C, C, L * 0.14, 0, Math.PI * 2);
  ctx.fill();
  return canvas;
}

// ----------------------------------------------------------------- duckweed
// A loose clump of tiny oval leaflets speckling the surface.
function drawDuckweed(rng) {
  const canvas = createCanvas(SIZE, SIZE);
  const ctx = canvas.getContext('2d');
  const spread = C * 0.62;
  const leaflets = Math.round(lerp(11, 16, rng()));
  for (let i = 0; i < leaflets; i++) {
    const a = i * 2.399963 + rng() * 0.8;
    const rr = spread * Math.sqrt(rng());
    const x = C + Math.cos(a) * rr;
    const y = C + Math.sin(a) * rr;
    const r = lerp(16, 30, rng());
    const rot = rng() * Math.PI;
    const hue = lerp(100, 130, rng());
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    // each leaflet: 2-3 joined ovals
    const lobes = rng() < 0.5 ? 2 : 3;
    for (let l = 0; l < lobes; l++) {
      const lx = (l - (lobes - 1) / 2) * r * 0.9;
      const g = ctx.createRadialGradient(lx - r * 0.25, -r * 0.25, 0, lx, 0, r);
      g.addColorStop(0, hsl(hue - 8, 0.42, 0.46));
      g.addColorStop(0.75, hsl(hue, 0.4, 0.33));
      g.addColorStop(1, hsl(hue + 6, 0.42, 0.24));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(lx, 0, r * 0.62, r * 0.48, 0, 0, Math.PI * 2);
      ctx.fill();
      // tiny sheen dot
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.beginPath();
      ctx.ellipse(lx - r * 0.18, -r * 0.14, r * 0.14, r * 0.09, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
  return canvas;
}

// ---------------------------------------------------------------- fern sprigs

function drawFern(rng) {
  const canvas = createCanvas(SIZE, SIZE);
  const ctx = canvas.getContext('2d');

  const hue = lerp(100, 155, rng());
  const sat = lerp(0.24, 0.36, rng());
  const light = lerp(0.23, 0.33, rng());
  const pairs = Math.round(lerp(9, 14, rng()));
  const curve = (rng() - 0.5) * SIZE * 0.5; // rachis bend
  const len = SIZE * lerp(0.82, 0.94, rng());
  const baseY = C + len / 2;

  // rachis (central stem): quadratic curve upward
  const tipX = C + curve * 0.4;
  const tipY = baseY - len;
  const midX = C + curve;
  const midY = baseY - len * 0.5;
  const stemAt = (t) => {
    // quadratic bezier point + tangent
    const x = (1 - t) * (1 - t) * C + 2 * (1 - t) * t * midX + t * t * tipX;
    const y = (1 - t) * (1 - t) * baseY + 2 * (1 - t) * t * midY + t * t * tipY;
    const dx = 2 * (1 - t) * (midX - C) + 2 * t * (tipX - midX);
    const dy = 2 * (1 - t) * (midY - baseY) + 2 * t * (tipY - midY);
    const dLen = Math.hypot(dx, dy) || 1;
    return { x, y, tx: dx / dLen, ty: dy / dLen };
  };

  ctx.strokeStyle = hsl(hue - 5, sat + 0.05, light - 0.08);
  ctx.lineWidth = 4.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(C, baseY);
  ctx.quadraticCurveTo(midX, midY, tipX, tipY);
  ctx.stroke();

  // paired leaflets along the rachis, shrinking toward the tip
  for (let i = 0; i < pairs; i++) {
    const t = 0.08 + (i / pairs) * 0.88;
    const p = stemAt(t);
    const taper = 1 - t * 0.75;
    const llen = SIZE * 0.16 * taper * lerp(0.85, 1.15, rng());
    const lwid = llen * lerp(0.24, 0.32, rng());
    for (const side of [-1, 1]) {
      // leaflet direction: perpendicular to stem, swept toward the tip
      const px = -p.ty * side;
      const py = p.tx * side;
      const sweep = 0.55; // lean toward tip
      let dx = px + p.tx * sweep;
      let dy = py + p.ty * sweep;
      const dl = Math.hypot(dx, dy);
      dx /= dl;
      dy /= dl;
      const ang = Math.atan2(dy, dx) + Math.PI / 2 + (rng() - 0.5) * 0.15;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(ang);
      const g = ctx.createLinearGradient(0, 0, 0, -llen);
      g.addColorStop(0, hsl(hue, sat, light - 0.05));
      g.addColorStop(1, hsl(hue - 8, sat + 0.06, light + 0.13));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(lwid, -llen * 0.45, 0, -llen);
      ctx.quadraticCurveTo(-lwid, -llen * 0.45, 0, 0);
      ctx.closePath();
      ctx.fill();
      // midrib
      ctx.strokeStyle = hsl(hue - 6, sat, light + 0.22, 0.35);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, -llen * 0.08);
      ctx.lineTo(0, -llen * 0.9);
      ctx.stroke();
      ctx.restore();
    }
  }
  return canvas;
}

// ---------------------------------------------------- water hyacinth clusters

function hyacinthFloret(ctx, rng, x, y, r, hueShift) {
  const petals = 6;
  const rot = rng() * Math.PI * 2;
  for (let i = 0; i < petals; i++) {
    const a = rot + (i / petals) * Math.PI * 2;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(a);
    const g = ctx.createLinearGradient(0, 0, 0, -r);
    g.addColorStop(0, hsl(268 + hueShift, 0.32, 0.52));
    g.addColorStop(1, hsl(276 + hueShift, 0.42, 0.74));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(0, -r * 0.55, r * 0.34, r * 0.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  // violet throat + tiny golden eye (water-hyacinth signature)
  const throat = ctx.createRadialGradient(x, y, 0, x, y, r * 0.4);
  throat.addColorStop(0, hsl(265 + hueShift, 0.55, 0.32));
  throat.addColorStop(1, hsl(268 + hueShift, 0.4, 0.45, 0));
  ctx.fillStyle = throat;
  ctx.beginPath();
  ctx.arc(x, y, r * 0.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#e8c95e';
  ctx.beginPath();
  ctx.arc(x, y, r * 0.09, 0, Math.PI * 2);
  ctx.fill();
}

function drawHyacinth(rng) {
  const canvas = createCanvas(SIZE, SIZE);
  const ctx = canvas.getContext('2d');
  const spread = C * 0.52;
  const florets = Math.round(lerp(7, 10, rng()));
  const hueShift = (rng() - 0.5) * 14;

  // whisper of shadow so the cluster coheres (kept extremely subtle)
  const back = ctx.createRadialGradient(C, C, 0, C, C, spread);
  back.addColorStop(0, 'rgba(25,18,40,0.16)');
  back.addColorStop(1, 'rgba(25,18,40,0)');
  ctx.fillStyle = back;
  ctx.beginPath();
  ctx.arc(C, C, spread, 0, Math.PI * 2);
  ctx.fill();

  // florets: one central, the rest packed close (golden-angle placement)
  const placed = [{ x: C, y: C, r: C * lerp(0.24, 0.28, rng()) }];
  for (let i = 1; i < florets; i++) {
    const a = i * 2.399963 + rng() * 0.5;
    const rr = spread * (0.42 + 0.5 * Math.sqrt(i / florets)) * lerp(0.9, 1.05, rng());
    placed.push({
      x: C + Math.cos(a) * rr,
      y: C + Math.sin(a) * rr,
      r: C * lerp(0.18, 0.24, rng()) * (1 - 0.18 * (i / florets)),
    });
  }
  // draw outer florets first so the central one overlaps them
  for (let i = placed.length - 1; i >= 0; i--) {
    hyacinthFloret(ctx, rng, placed[i].x, placed[i].y, placed[i].r, hueShift);
  }
  return canvas;
}

// ------------------------------------------------------------------ generate

// Seven unique lily pads — every one gets its own seed, so shape, hue, veins,
// blemishes, bites and droplets all differ.
for (let i = 0; i < 7; i++) {
  save(drawLilyPad(mulberry32(1200 + i * 97)), `lilypad-${i + 1}.png`);
}

// Three water lilies — cream-white, dusk-pink, pale golden lotus.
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
save(
  drawWaterLily(mulberry32(53), {
    outerBase: '#b08a4e', outerTip: '#ecd9a8',
    midBase: '#c29d5e', midTip: '#f4e6bc',
    innerBase: '#d4b271', innerTip: '#fbf0cd',
  }),
  'waterlily-gold.png',
);

// Three unique floating fern sprigs.
for (let i = 0; i < 3; i++) {
  save(drawFern(mulberry32(7100 + i * 131)), `fern-${i + 1}.png`);
}

// Two round lotus leaves (ringed, dimpled, upturned rims).
for (let i = 0; i < 2; i++) {
  save(drawLotusLeaf(mulberry32(9300 + i * 173)), `lotus-${i + 1}.png`);
}

// Two water-lettuce rosettes.
for (let i = 0; i < 2; i++) {
  save(drawWaterLettuce(mulberry32(9500 + i * 197)), `lettuce-${i + 1}.png`);
}

// Two duckweed clumps.
for (let i = 0; i < 2; i++) {
  save(drawDuckweed(mulberry32(9700 + i * 211)), `duckweed-${i + 1}.png`);
}

// Two unique water-hyacinth blossom clusters (lavender accent).
for (let i = 0; i < 2; i++) {
  save(drawHyacinth(mulberry32(8200 + i * 149)), `hyacinth-${i + 1}.png`);
}
