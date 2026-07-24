// Water beads on a superhydrophobic pad. Pure math, pad-local px coords.
export function spawnDroplet(rng, padRadius, cfg) {
  const a = rng() * Math.PI * 2;
  const d = Math.sqrt(rng()) * padRadius * 0.6;
  const r = cfg.droplets.rMin + rng() * (cfg.droplets.rMax - cfg.droplets.rMin);
  return { x: Math.cos(a) * d, y: Math.sin(a) * d, r, vx: 0, vy: 0 };
}

export function stepDroplets(droplets, slope, padRadius, dtSec, cfg) {
  const events = [];
  const damp = Math.min(1, cfg.droplets.friction * dtSec);
  for (const d of droplets) {
    d.vx += slope.x * cfg.droplets.slideAccel * dtSec;
    d.vy += slope.y * cfg.droplets.slideAccel * dtSec;
    d.vx -= d.vx * damp;
    d.vy -= d.vy * damp;
    d.x += d.vx * dtSec;
    d.y += d.vy * dtSec;
  }
  // merge touching pairs (larger absorbs smaller, volume conserved)
  for (let i = droplets.length - 1; i >= 0; i--) {
    for (let j = i - 1; j >= 0; j--) {
      const a = droplets[i];
      const b = droplets[j];
      if (Math.hypot(a.x - b.x, a.y - b.y) < a.r + b.r) {
        b.r = Math.min(cfg.droplets.maxR, Math.cbrt(a.r ** 3 + b.r ** 3));
        droplets.splice(i, 1);
        break;
      }
    }
  }
  // roll off the rim
  for (let i = droplets.length - 1; i >= 0; i--) {
    const d = droplets[i];
    if (Math.hypot(d.x, d.y) > padRadius * cfg.droplets.edgeFactor) {
      events.push({ x: d.x, y: d.y, r: d.r });
      droplets.splice(i, 1);
    }
  }
  return events;
}
