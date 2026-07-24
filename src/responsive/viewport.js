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

export function padMeshDensityForViewport(w, h, cfg) {
  if (w * h < cfg.flowers.referenceArea * 0.6) return { verticesX: 4, verticesY: 4 }; // below 60% of reference area (small screens), drop to a 4x4 mesh
  return cfg.pads.mesh;
}

export function prefersReducedMotion(matchMediaFn) {
  try {
    return !!matchMediaFn && matchMediaFn('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}
