const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export function createFlowerSpecs(count, bounds, rng, cfg) {
  const specs = [];
  const layers = cfg.flowers.depthLayers;
  for (let i = 0; i < count; i++) {
    const depth = i % layers;
    const scale = cfg.flowers.scaleByDepth[depth] * lerp(0.9, 1.1, rng());
    const x = rng() * bounds.width;
    const y = rng() * bounds.height;
    specs.push({
      textureIndex: Math.floor(rng() * 1000000),
      depth,
      x,
      y,
      homeX: x,
      homeY: y,
      scale,
      // collision radius derived from on-screen size (PNGs have transparent margins)
      radius: cfg.flowers.sizePx * scale * cfg.flowers.collisionRadiusFactor,
      rotation: rng() * Math.PI * 2,
      spin: lerp(cfg.flowers.spin.min, cfg.flowers.spin.max, rng()),
      vx: 0,
      vy: 0,
      bobAmp: lerp(cfg.flowers.bob.ampMin, cfg.flowers.bob.ampMax, rng()),
      bobFreq: lerp(cfg.flowers.bob.freqMin, cfg.flowers.bob.freqMax, rng()),
      bobPhase: rng() * Math.PI * 2,
      bobOffset: 0,
    });
  }
  // Relax into non-overlapping rest positions, then pin those as each flower's
  // home so it can settle back there after the cursor disturbs it.
  for (let r = 0; r < 12; r++) {
    resolveFlowerCollisions(specs, cfg);
    for (const s of specs) {
      s.x = clamp(s.x, s.radius, bounds.width - s.radius);
      s.y = clamp(s.y, s.radius, bounds.height - s.radius);
      s.vx = 0;
      s.vy = 0;
    }
  }
  for (const s of specs) {
    s.homeX = s.x;
    s.homeY = s.y;
  }
  return specs;
}

export function stepFlowerSpec(spec, dtSec, timeSec, cfg) {
  // Damped spring pulling the flower back toward its home position.
  const k = cfg.flowers.homeStiffness;
  const damp = Math.min(1, cfg.flowers.homeDamping * dtSec);
  spec.vx += (spec.homeX - spec.x) * k * dtSec;
  spec.vy += (spec.homeY - spec.y) * k * dtSec;
  spec.vx -= spec.vx * damp;
  spec.vy -= spec.vy * damp;

  spec.x += spec.vx * dtSec;
  spec.y += spec.vy * dtSec;

  spec.rotation += spec.spin * dtSec;
  spec.bobOffset = spec.bobAmp * Math.sin(2 * Math.PI * spec.bobFreq * timeSec + spec.bobPhase);
  return spec;
}

// Keep flowers from overlapping: push overlapping pairs apart (position) and
// add a small velocity impulse so they "bounce" off each other. Pure — mutates
// the specs' x/y/vx/vy in place. O(n^2), fine for the flower counts we use.
export function resolveFlowerCollisions(specs, cfg) {
  const iterations = cfg.flowers.collisionIterations;
  const bounce = cfg.flowers.bounce;
  for (let it = 0; it < iterations; it++) {
    for (let i = 0; i < specs.length; i++) {
      const a = specs[i];
      for (let j = i + 1; j < specs.length; j++) {
        const b = specs[j];
        let dx = b.x - a.x;
        let dy = b.y - a.y;
        const min = a.radius + b.radius;
        let dist = Math.hypot(dx, dy);
        if (dist === 0) {
          // exactly coincident: separate deterministically along x
          dx = min;
          dy = 0;
          dist = min;
        }
        if (dist < min) {
          const overlap = min - dist;
          const nx = dx / dist;
          const ny = dy / dist;
          const push = overlap * 0.5;
          a.x -= nx * push;
          a.y -= ny * push;
          b.x += nx * push;
          b.y += ny * push;
          const impulse = bounce * overlap;
          a.vx -= nx * impulse;
          a.vy -= ny * impulse;
          b.vx += nx * impulse;
          b.vy += ny * impulse;
        }
      }
    }
  }
  return specs;
}
