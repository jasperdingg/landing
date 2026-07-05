import { describe, it, expect } from 'vitest';
import { createFlowerSpecs } from '../src/scene/flowerSpec.js';
import { mulberry32 } from '../src/util/rng.js';
import { config } from '../src/config.js';

const bounds = { width: 1280, height: 720, margin: 120 };

describe('createFlowerSpecs', () => {
  it('creates the requested count within bounds', () => {
    const specs = createFlowerSpecs(30, bounds, mulberry32(1), config);
    expect(specs).toHaveLength(30);
    for (const s of specs) {
      expect(s.x).toBeGreaterThanOrEqual(0);
      expect(s.x).toBeLessThanOrEqual(bounds.width);
      expect(s.y).toBeGreaterThanOrEqual(0);
      expect(s.y).toBeLessThanOrEqual(bounds.height);
    }
  });

  it('distributes flowers across all depth layers', () => {
    const specs = createFlowerSpecs(30, bounds, mulberry32(2), config);
    const depths = new Set(specs.map((s) => s.depth));
    expect(depths).toEqual(new Set([0, 1, 2]));
  });

  it('gives each flower a drift speed within the configured range', () => {
    const specs = createFlowerSpecs(30, bounds, mulberry32(3), config);
    const { speedMin, speedMax } = config.flowers.drift;
    for (const s of specs) {
      const speed = Math.hypot(s.baseVx, s.baseVy);
      expect(speed).toBeGreaterThanOrEqual(speedMin - 1e-6);
      expect(speed).toBeLessThanOrEqual(speedMax + 1e-6);
    }
  });
});
