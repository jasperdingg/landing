let seedCounter = 1;
export function spawnRipple(x, y, cfg) {
  return { x, y, age: 0, life: cfg.ripples.ring.life, seed: seedCounter++ };
}

export function stepRipples(ripples, dtSec, cfg) {
  const next = [];
  for (const r of ripples) {
    const age = r.age + dtSec;
    if (age < r.life) next.push({ ...r, age });
  }
  return next.length > cfg.ripples.maxRipples ? next.slice(-cfg.ripples.maxRipples) : next;
}

export function rippleRadius(r, cfg) {
  return r.age * cfg.ripples.ring.speed;
}

export function rippleAlpha(r, cfg) {
  const t = r.age / r.life;
  return Math.max(0, 1 - t) * cfg.ripples.ring.strength;
}
