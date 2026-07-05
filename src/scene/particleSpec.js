const lerp = (a, b, t) => a + (b - a) * t;

export function createParticleSpecs(count, bounds, rng, cfg) {
  const p = cfg.particles;
  const specs = [];
  for (let i = 0; i < count; i++) {
    const x = rng() * bounds.width;
    specs.push({
      x,
      baseX: x,
      y: rng() * bounds.height,
      size: lerp(p.sizeMin, p.sizeMax, rng()),
      alpha: lerp(p.alphaMin, p.alphaMax, rng()),
      vy: -lerp(p.speedMin, p.speedMax, rng()),
      swayAmp: p.swayAmp * lerp(0.5, 1, rng()),
      swayFreq: lerp(p.swayFreqMin, p.swayFreqMax, rng()),
      swayPhase: rng() * Math.PI * 2,
    });
  }
  return specs;
}

export function stepParticle(spec, dtSec, timeSec, bounds) {
  spec.y += spec.vy * dtSec;
  spec.x = spec.baseX + spec.swayAmp * Math.sin(2 * Math.PI * spec.swayFreq * timeSec + spec.swayPhase);
  if (spec.y < -spec.size * 10) spec.y = bounds.height + spec.size * 10;
  return spec;
}
