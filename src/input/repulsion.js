export function repulsionForce(fx, fy, px, py, radius, strength) {
  const dx = fx - px;
  const dy = fy - py;
  const dist = Math.hypot(dx, dy);
  if (dist === 0 || dist >= radius) return { x: 0, y: 0 };
  const falloff = 1 - dist / radius;
  const mag = strength * falloff;
  return { x: (dx / dist) * mag, y: (dy / dist) * mag };
}
