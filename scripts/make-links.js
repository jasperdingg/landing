// Generates the three clickable "link pad" textures into public/links/
// (separate from public/flowers/ so the flora manifest ignores them).
// Each is a lily pad with a mark engraved into the leaf: octocat / in / @.
// Run: node scripts/make-links.js
import { createCanvas } from '@napi-rs/canvas';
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

  // engraved mark: dark press + light face = carved into the leaf.
  // Spans nearly the whole pad; slight down-left bias dodges the notch.
  ctx.save();
  ctx.translate(C - R * 0.06, C + R * 0.1);
  ctx.globalAlpha = 0.5;
  ctx.fillStyle = 'rgba(4, 26, 15, 1)';
  ctx.save();
  ctx.translate(0, 3);
  drawMark(ctx);
  ctx.restore();
  ctx.globalAlpha = 0.62;
  ctx.fillStyle = 'rgba(214, 240, 220, 1)';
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

function markEmail(ctx) {
  ctx.font = '700 430px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('@', 0, 24);
}

function markLinkedIn(ctx) {
  ctx.font = '800 380px Arial, Helvetica, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('in', 0, 20);
}

function markGitHub(ctx) {
  // simplified octocat-head silhouette: round head + two pointed ears
  const r = 158;
  ctx.beginPath();
  ctx.arc(0, 30, r, 0, Math.PI * 2);
  ctx.fill();
  // ears: clear triangles rising well above the head
  ctx.beginPath();
  ctx.moveTo(-r * 0.88, 30 - r * 0.38);
  ctx.lineTo(-r * 0.72, 30 - r * 1.34);
  ctx.lineTo(-r * 0.18, 30 - r * 0.94);
  ctx.closePath();
  ctx.moveTo(r * 0.88, 30 - r * 0.38);
  ctx.lineTo(r * 0.72, 30 - r * 1.34);
  ctx.lineTo(r * 0.18, 30 - r * 0.94);
  ctx.closePath();
  ctx.fill();
}

save(drawLinkPad(501, markGitHub), 'linkpad-github.png');
save(drawLinkPad(502, markLinkedIn), 'linkpad-linkedin.png');
save(drawLinkPad(503, markEmail), 'linkpad-email.png');
