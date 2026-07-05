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
    specs.push({
      textureIndex: Math.floor(rng() * 1000000),
      depth,
      x: rng() * bounds.width,
      y: rng() * bounds.height,
      scale: cfg.flowers.scaleByDepth[depth] * lerp(0.8, 1.2, rng()),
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
