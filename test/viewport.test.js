import { describe, it, expect } from 'vitest';
import { flowerCountForViewport, particleCountForViewport, prefersReducedMotion, padMeshDensityForViewport } from '../src/responsive/viewport.js';
import { config } from '../src/config.js';

describe('flowerCountForViewport', () => {
  it('returns ~baseCount at the reference viewport', () => {
    const n = flowerCountForViewport(1280, 720, config);
    expect(n).toBe(config.flowers.baseCount);
  });

  it('scales down on small screens but never below minCount', () => {
    const small = flowerCountForViewport(360, 640, config);
    expect(small).toBeGreaterThanOrEqual(config.flowers.minCount);
    expect(small).toBeLessThan(config.flowers.baseCount);
  });

  it('scales up on large screens', () => {
    expect(flowerCountForViewport(2560, 1440, config)).toBeGreaterThan(config.flowers.baseCount);
  });

  it('floors at minCount for a tiny viewport', () => {
    expect(flowerCountForViewport(100, 100, config)).toBe(config.flowers.minCount);
  });
});

describe('particleCountForViewport', () => {
  it('returns ~baseCount at the reference viewport and respects the floor', () => {
    expect(particleCountForViewport(1280, 720, config)).toBe(config.particles.baseCount);
    expect(particleCountForViewport(100, 100, config)).toBe(config.particles.minCount);
  });
});

describe('prefersReducedMotion', () => {
  const mm = (matches) => () => ({ matches });
  it('reads the media query result', () => {
    expect(prefersReducedMotion(mm(true))).toBe(true);
    expect(prefersReducedMotion(mm(false))).toBe(false);
  });
  it('is false when matchMedia is unavailable', () => {
    expect(prefersReducedMotion(undefined)).toBe(false);
  });
});

describe('padMeshDensityForViewport', () => {
  it('full mesh on desktop, reduced on small screens', () => {
    expect(padMeshDensityForViewport(1920, 1080, config)).toEqual(config.pads.mesh);
    expect(padMeshDensityForViewport(390, 844, config)).toEqual({ verticesX: 4, verticesY: 4 });
  });
});
