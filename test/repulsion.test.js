import { describe, it, expect } from 'vitest';
import { repulsionForce } from '../src/input/repulsion.js';

describe('repulsionForce', () => {
  it('is zero when the flower is beyond the radius', () => {
    expect(repulsionForce(200, 0, 0, 0, 150, 900)).toEqual({ x: 0, y: 0 });
  });

  it('points away from the pointer', () => {
    const f = repulsionForce(10, 0, 0, 0, 150, 900); // flower right of pointer
    expect(f.x).toBeGreaterThan(0);
    expect(f.y).toBeCloseTo(0, 5);
  });

  it('is stronger closer to the pointer (linear falloff)', () => {
    const near = repulsionForce(10, 0, 0, 0, 150, 900);
    const far = repulsionForce(140, 0, 0, 0, 150, 900);
    expect(Math.hypot(near.x, near.y)).toBeGreaterThan(Math.hypot(far.x, far.y));
  });

  it('returns zero at exactly the pointer position (no divide-by-zero)', () => {
    expect(repulsionForce(0, 0, 0, 0, 150, 900)).toEqual({ x: 0, y: 0 });
  });

  it('points away in both axes for a diagonal offset', () => {
    const f = repulsionForce(30, 40, 0, 0, 150, 900); // dist = 50
    expect(f.x).toBeGreaterThan(0);
    expect(f.y).toBeGreaterThan(0);
    expect(Math.hypot(f.x, f.y)).toBeLessThanOrEqual(900);
  });

  it('returns zero exactly at the radius boundary (>= branch)', () => {
    expect(repulsionForce(150, 0, 0, 0, 150, 900)).toEqual({ x: 0, y: 0 });
  });
});
