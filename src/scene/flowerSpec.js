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
