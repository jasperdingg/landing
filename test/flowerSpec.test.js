import { describe, it, expect } from 'vitest';
import { createFlowerSpecs, stepFlowerSpec, resolveFlowerCollisions } from '../src/scene/flowerSpec.js';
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

describe('stepFlowerSpec', () => {
  const baseBounds = { width: 100, height: 100, margin: 10 };

  it('advances position by velocity * dtSec', () => {
    const spec = makeSpec({ x: 10, y: 10, baseVx: 20, baseVy: 0, vx: 20, vy: 0 });
    stepFlowerSpec(spec, 0.5, 0, baseBounds, config);
    expect(spec.x).toBeCloseTo(20, 5);
  });

  it('wraps x around the right edge', () => {
    const spec = makeSpec({ x: 109, y: 10, baseVx: 20, baseVy: 0, vx: 20, vy: 0 });
    stepFlowerSpec(spec, 0.5, 0, baseBounds, config); // x -> 119, > width+margin(110)
    expect(spec.x).toBeCloseTo(119 - (baseBounds.width + 2 * baseBounds.margin), 5);
  });

  it('eases a disturbed velocity back toward the base drift', () => {
    const spec = makeSpec({ x: 50, y: 50, baseVx: 5, baseVy: 0, vx: 105, vy: 0 });
    stepFlowerSpec(spec, 0.1, 0, baseBounds, config);
    expect(spec.vx).toBeLessThan(105);
    expect(spec.vx).toBeGreaterThan(5);
  });

  it('sets bobOffset from amplitude and phase', () => {
    const spec = makeSpec({ x: 50, y: 50, bobAmp: 10, bobFreq: 0.25, bobPhase: 0 });
    stepFlowerSpec(spec, 0.016, 1, baseBounds, config); // sin(2π*0.25*1)=sin(π/2)=1
    expect(spec.bobOffset).toBeCloseTo(10, 5);
  });
});

function makeSpec(overrides) {
  return {
    textureIndex: 0, depth: 0, x: 0, y: 0, scale: 1, rotation: 0, spin: 0,
    baseVx: 0, baseVy: 0, vx: 0, vy: 0, bobAmp: 0, bobFreq: 0, bobPhase: 0, bobOffset: 0,
    ...overrides,
  };
}

describe('resolveFlowerCollisions', () => {
  const cfg = { flowers: { collisionIterations: 3, bounce: 5 } };
  const flower = (o) => ({ x: 0, y: 0, vx: 0, vy: 0, radius: 40, ...o });

  it('separates two overlapping flowers so they no longer overlap', () => {
    const a = flower({ x: 100, y: 100 });
    const b = flower({ x: 120, y: 100 }); // 20 apart, radii sum 80 → overlapping
    resolveFlowerCollisions([a, b], cfg);
    const dist = Math.hypot(b.x - a.x, b.y - a.y);
    expect(dist).toBeGreaterThanOrEqual(a.radius + b.radius - 1e-6);
  });

  it('pushes them apart and imparts opposite bounce velocities', () => {
    const a = flower({ x: 100, y: 100 });
    const b = flower({ x: 130, y: 100 });
    resolveFlowerCollisions([a, b], cfg);
    expect(a.x).toBeLessThan(100);
    expect(b.x).toBeGreaterThan(130);
    expect(a.vx).toBeLessThan(0);
    expect(b.vx).toBeGreaterThan(0);
  });

  it('leaves non-overlapping flowers untouched', () => {
    const a = flower({ x: 0, y: 0, vx: 1, vy: 2 });
    const b = flower({ x: 200, y: 0, vx: 3, vy: 4 });
    resolveFlowerCollisions([a, b], cfg);
    expect(a).toMatchObject({ x: 0, y: 0, vx: 1, vy: 2 });
    expect(b).toMatchObject({ x: 200, y: 0, vx: 3, vy: 4 });
  });
});
