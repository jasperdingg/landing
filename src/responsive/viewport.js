export function flowerCountForViewport(w, h, cfg) {
  const ratio = (w * h) / cfg.flowers.referenceArea;
  const count = Math.round(cfg.flowers.baseCount * Math.sqrt(ratio));
  return Math.max(cfg.flowers.minCount, count);
}

export function particleCountForViewport(w, h, cfg) {
  const ratio = (w * h) / cfg.flowers.referenceArea;
  const count = Math.round(cfg.particles.baseCount * Math.sqrt(ratio));
  return Math.max(cfg.particles.minCount, count);
}

export function prefersReducedMotion(matchMediaFn) {
  try {
    return !!matchMediaFn && matchMediaFn('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}
