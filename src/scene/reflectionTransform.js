export function reflectionTransform(spec, cfg) {
  return {
    x: spec.x,
    y: spec.y + spec.bobOffset + spec.radius * cfg.reflection.offsetFactor,
    rotation: -spec.rotation,
    alpha: cfg.reflection.alpha,
  };
}
