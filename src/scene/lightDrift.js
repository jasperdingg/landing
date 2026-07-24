// Slow drift of the pond's light on incommensurate minute-scale periods.
export function driftLight(elapsed, cfg) {
  const d = cfg.lightDrift.depth;
  const p = cfg.lightDrift.periodSec;
  const w = (mul, phase) => 1 + d * Math.sin((elapsed / (p * mul)) * Math.PI * 2 + phase);
  return {
    caustic: w(1, 0),
    ray: w(1.37, 2.1),
    shaft: w(0.81, 4.2),
  };
}
