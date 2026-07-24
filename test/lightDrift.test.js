import { describe, it, expect } from 'vitest';
import { driftLight } from '../src/scene/lightDrift.js';
import { config } from '../src/config.js';

describe('driftLight', () => {
  it('stays inside the configured band and actually drifts', () => {
    const seen = new Set();
    for (let t = 0; t < 400; t += 13) {
      const d = driftLight(t, config);
      for (const v of [d.caustic, d.ray, d.shaft]) {
        expect(v).toBeGreaterThanOrEqual(1 - config.lightDrift.depth - 1e-9);
        expect(v).toBeLessThanOrEqual(1 + config.lightDrift.depth + 1e-9);
      }
      seen.add(d.caustic.toFixed(3));
    }
    expect(seen.size).toBeGreaterThan(5);
  });
});
