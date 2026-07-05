const lerp = (a, b, t) => a + (b - a) * t;

export function createFlowerSpecs(count, bounds, rng, cfg) {
  const specs = [];
  const layers = cfg.flowers.depthLayers;
  for (let i = 0; i < count; i++) {
    const depth = i % layers;
    const speed = lerp(cfg.flowers.drift.speedMin, cfg.flowers.drift.speedMax, rng());
    const angle = rng() * Math.PI * 2;
    const baseVx = Math.cos(angle) * speed;
    const baseVy = Math.sin(angle) * speed;
    const scale = cfg.flowers.scaleByDepth[depth] * lerp(0.9, 1.1, rng());
    specs.push({
      textureIndex: Math.floor(rng() * 1000000),
      depth,
      x: rng() * bounds.width,
      y: rng() * bounds.height,
      scale,
      // collision radius derived from on-screen size (PNGs have transparent margins)
      radius: cfg.flowers.sizePx * scale * cfg.flowers.collisionRadiusFactor,
      rotation: rng() * Math.PI * 2,
      spin: lerp(cfg.flowers.spin.min, cfg.flowers.spin.max, rng()),
      baseVx,
      baseVy,
      vx: baseVx,
      vy: baseVy,
      bobAmp: lerp(cfg.flowers.bob.ampMin, cfg.flowers.bob.ampMax, rng()),
      bobFreq: lerp(cfg.flowers.bob.freqMin, cfg.flowers.bob.freqMax, rng()),
      bobPhase: rng() * Math.PI * 2,
      bobOffset: 0,
    });
  }
  return specs;
}

export function stepFlowerSpec(spec, dtSec, timeSec, bounds, cfg) {
  const k = Math.min(1, cfg.repulsion.springBack * dtSec);
  spec.vx += (spec.baseVx - spec.vx) * k;
  spec.vy += (spec.baseVy - spec.vy) * k;

  spec.x += spec.vx * dtSec;
  spec.y += spec.vy * dtSec;

  const spanX = bounds.width + 2 * bounds.margin;
  const spanY = bounds.height + 2 * bounds.margin;
  if (spec.x < -bounds.margin) spec.x += spanX;
  if (spec.x > bounds.width + bounds.margin) spec.x -= spanX;
  if (spec.y < -bounds.margin) spec.y += spanY;
  if (spec.y > bounds.height + bounds.margin) spec.y -= spanY;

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
