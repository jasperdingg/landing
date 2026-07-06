// Generates the three clickable "link pad" textures into public/links/
// (separate from public/flowers/ so the flora manifest ignores them).
// Each is a lily pad with a mark engraved into the leaf: octocat / in / @.
// Run: node scripts/make-links.js
import { createCanvas, Path2D } from '@napi-rs/canvas';
import { writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const SIZE = 640;
const C = SIZE / 2;
const outDir = join(dirname(dirname(fileURLToPath(import.meta.url))), 'public', 'links');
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

function drawLinkPad(seed, drawMark) {
  const canvas = createCanvas(SIZE, SIZE);
  const ctx = canvas.getContext('2d');
  const rng = mulberry32(seed);
  const R = SIZE * 0.465;

  // notch pinned to the upper-right so the engraved mark (offset lower-left)
  // never gets sliced by it
  const notchAngle = -0.7 + (rng() - 0.5) * 0.3;
  const notchHalf = (lerp(13, 18, rng()) * Math.PI) / 180;
  const p1 = rng() * Math.PI * 2;
  const p2 = rng() * Math.PI * 2;
  const steps = 140;
  const padPath = () => {
    ctx.beginPath();
    ctx.moveTo(C, C);
    for (let i = 0; i <= steps; i++) {
      const a = notchAngle + notchHalf + (i / steps) * (Math.PI * 2 - 2 * notchHalf);
      const r = R * (1 + 0.024 * Math.sin(a * 6 + p1) + 0.014 * Math.sin(a * 13 + p2));
      ctx.lineTo(C + Math.cos(a) * r, C + Math.sin(a) * r);
    }
    ctx.closePath();
  };

  padPath();
  const g = ctx.createRadialGradient(C, C, R * 0.06, C, C, R);
  g.addColorStop(0, 'hsl(140, 34%, 42%)');
  g.addColorStop(0.55, 'hsl(144, 38%, 33%)');
  g.addColorStop(1, 'hsl(150, 42%, 22%)');
  ctx.fillStyle = g;
  ctx.fill();

  ctx.save();
  padPath();
  ctx.clip();

  // light veins
  ctx.strokeStyle = 'hsl(134, 32%, 62%)';
  const veins = 20;
  for (let i = 0; i < veins; i++) {
    const a = notchAngle + notchHalf + ((i + 0.5) / veins) * (Math.PI * 2 - 2 * notchHalf);
    ctx.globalAlpha = lerp(0.1, 0.2, rng());
    ctx.lineWidth = lerp(1.2, 2.2, rng());
    ctx.beginPath();
    ctx.moveTo(C, C);
    ctx.quadraticCurveTo(
      C + Math.cos(a) * R * 0.5,
      C + Math.sin(a) * R * 0.5,
      C + Math.cos(a) * R * 0.96,
      C + Math.sin(a) * R * 0.96,
    );
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  // the actual logo, covering the whole pad (clipped by the leaf edge)
  ctx.save();
  ctx.translate(C, C);
  drawMark(ctx);
  ctx.restore();

  // sheen + rim
  const sheen = ctx.createRadialGradient(C - R * 0.45, C - R * 0.5, 0, C - R * 0.45, C - R * 0.5, R * 1.1);
  sheen.addColorStop(0, 'rgba(255,255,255,0.10)');
  sheen.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, SIZE, SIZE);
  const rim = ctx.createRadialGradient(C, C, R * 0.82, C, C, R);
  rim.addColorStop(0, 'rgba(0,0,0,0)');
  rim.addColorStop(1, 'rgba(0,10,6,0.35)');
  ctx.fillStyle = rim;
  ctx.fillRect(0, 0, SIZE, SIZE);
  ctx.restore();

  // a faint warm ring whispers "this one is special"
  padPath();
  ctx.strokeStyle = 'rgba(238, 216, 150, 0.4)';
  ctx.lineWidth = 3.5;
  ctx.stroke();
  padPath();
  ctx.strokeStyle = 'rgba(10, 40, 25, 0.5)';
  ctx.lineWidth = 2;
  ctx.stroke();

  return canvas;
}

// --- marks (drawn centred at origin) ---

// GitHub: the real octocat mark (official octicon path, 16x16 viewBox),
// black roundel with the cat knocked out — scaled to span the pad.
const GITHUB_PATH =
  'M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 ' +
  '0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 ' +
  '1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 ' +
  '0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27s1.36.09 2 .27c1.53-1.04 ' +
  '2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 ' +
  '3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z';

function markGitHub(ctx) {
  const size = 560; // spans the pad; edges clip against the leaf
  ctx.save();
  ctx.translate(-size / 2, -size / 2);
  ctx.scale(size / 16, size / 16);
  ctx.fillStyle = '#181717';
  ctx.fill(new Path2D(GITHUB_PATH));
  ctx.restore();
}

// LinkedIn: blue roundel with the white "in".
function markLinkedIn(ctx) {
  const r = 285;
  ctx.fillStyle = '#0a66c2';
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 300px Arial, Helvetica, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('in', 0, 30);
  // the dot of the i reads better with a touch more separation
}

// Gmail: the colored envelope M, spanning the pad.
function markEmail(ctx) {
  const W = 560;
  const H = 420;
  const bw = 126; // bar width
  const top = -H / 2;
  const bottom = H / 2;
  const left = -W / 2;
  const right = W / 2;
  const valley = top + H * 0.62;
  const innerValley = top + H * 0.34;

  // left bar (blue) and right bar (green)
  const bar = (x, color) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(x, top, bw, H, 26);
    ctx.fill();
  };
  bar(left, '#4285f4');
  bar(right - bw, '#34a853');

  // dark-red cap sloping across the top of the blue bar
  ctx.fillStyle = '#c5221f';
  ctx.beginPath();
  ctx.moveTo(left, top);
  ctx.lineTo(left + bw, top);
  ctx.lineTo(left + bw, top + 64);
  ctx.lineTo(left, top + 170);
  ctx.closePath();
  ctx.fill();

  // yellow cap sloping across the top of the green bar
  ctx.fillStyle = '#fbbc04';
  ctx.beginPath();
  ctx.moveTo(right - bw, top);
  ctx.lineTo(right, top);
  ctx.lineTo(right, top + 170);
  ctx.lineTo(right - bw, top + 64);
  ctx.closePath();
  ctx.fill();

  // red chevron over everything
  ctx.fillStyle = '#ea4335';
  ctx.beginPath();
  ctx.moveTo(left, top);
  ctx.lineTo(0, valley);
  ctx.lineTo(right, top);
  ctx.lineTo(right - bw, top);
  ctx.lineTo(0, innerValley);
  ctx.lineTo(left + bw, top);
  ctx.closePath();
  ctx.fill();
}

save(drawLinkPad(501, markGitHub), 'linkpad-github.png');
save(drawLinkPad(502, markLinkedIn), 'linkpad-linkedin.png');
save(drawLinkPad(503, markEmail), 'linkpad-email.png');
