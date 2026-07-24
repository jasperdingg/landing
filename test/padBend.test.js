import { describe, it, expect } from 'vitest';
import { computeBentPositions } from '../src/scene/padBend.js';

describe('computeBentPositions', () => {
  const base = [0, 0, 100, 0, 0, 100, 100, 100]; // 4 corners, local px
  const mid = { x: 50, y: 50 };

  it('uniform slope produces zero bend (pure translation is excluded)', () => {
    const out = new Array(base.length);
    const slope = () => ({ x: 0.05, y: -0.02 });
    computeBentPositions(base, out, 500, 400, 1, slope(mid.x, mid.y), slope, 30);
    for (let i = 0; i < base.length; i++) expect(out[i]).toBeCloseTo(base[i], 6);
  });

  it('slope varying across the pad bends edges relative to the center', () => {
    const out = new Array(base.length);
    // slope grows with world x: right edge bends harder than left
    const slope = (wx) => ({ x: (wx - 500) * 0.001, y: 0 });
    computeBentPositions(base, out, 500, 400, 1, slope(500 + (mid.x - 50)), slope, 30);
    expect(out[0]).toBeLessThan(base[0]);     // left corner pulled -x
    expect(out[2]).toBeGreaterThan(base[2]);  // right corner pushed +x
    expect(out[1]).toBeCloseTo(base[1], 6);   // y untouched
  });
});
