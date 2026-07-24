import { describe, it, expect } from 'vitest';
import { createFlowerSpecs, createColonySpecs, stepFlowerSpec, resolveFlowerCollisions } from '../src/scene/flowerSpec.js';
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

  it('pins each flower home to its (relaxed) position and starts at rest', () => {
    const specs = createFlowerSpecs(30, bounds, mulberry32(3), config);
    for (const s of specs) {
      expect(s.homeX).toBe(s.x);
      expect(s.homeY).toBe(s.y);
      expect(s.vx).toBe(0);
      expect(s.vy).toBe(0);
    }
  });
});

describe('stepFlowerSpec', () => {
  it('springs a displaced flower back toward its home', () => {
    const spec = makeSpec({ x: 100, homeX: 0, vx: 0 });
    stepFlowerSpec(spec, 0.1, 0, config);
    expect(spec.vx).toBeLessThan(0); // accelerated toward home (x=0)
    expect(spec.x).toBeLessThan(100); // and moved that way
  });

  it('damps velocity toward rest when at home', () => {
    const spec = makeSpec({ x: 0, homeX: 0, vx: 100 });
    stepFlowerSpec(spec, 0.1, 0, config);
    expect(spec.vx).toBeLessThan(100);
    expect(spec.vx).toBeGreaterThan(0);
  });

  it('stays put when already at home and at rest', () => {
    const spec = makeSpec({ x: 40, y: 60, homeX: 40, homeY: 60, vx: 0, vy: 0 });
    stepFlowerSpec(spec, 0.1, 0, config);
    expect(spec.x).toBeCloseTo(40, 6);
    expect(spec.y).toBeCloseTo(60, 6);
  });

  it('sets bobOffset from amplitude and phase', () => {
    const spec = makeSpec({ bobAmp: 10, bobFreq: 0.25, bobPhase: 0 });
    stepFlowerSpec(spec, 0.016, 1, config); // sin(2π*0.25*1)=sin(π/2)=1
    expect(spec.bobOffset).toBeCloseTo(10, 5);
  });
});

function makeSpec(overrides) {
  return {
    textureIndex: 0, depth: 0, x: 0, y: 0, homeX: 0, homeY: 0, scale: 1, rotation: 0, spin: 0,
    vx: 0, vy: 0, bobAmp: 0, bobFreq: 0, bobPhase: 0, bobOffset: 0,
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

describe('createColonySpecs', () => {
  const bounds = { width: 1400, height: 900 };
  const corridorBox = (cfg, b) => ({
    x: 0,
    y: b.height * cfg.colonies.corridorY,
    w: b.width,
    h: b.height * cfg.colonies.corridorH,
  });

  it('assigns roles with a pad majority and tags every ambient spec with a colony', () => {
    const specs = createColonySpecs(40, bounds, mulberry32(5), config, null);
    const pads = specs.filter((s) => s.role === 'pad');
    const flora = specs.filter((s) => s.role === 'flora');
    expect(pads.length + flora.length).toBe(40);
    expect(pads.length).toBeGreaterThan(flora.length);
    for (const s of specs) expect(Number.isInteger(s.colony)).toBe(true);
  });

  it('keeps homes out of avoid boxes and mostly out of the koi corridor', () => {
    const avoid = { x: 30, y: 20, w: 500, h: 260 }; // name zone
    const layout = { avoid: [avoid] };
    const specs = createColonySpecs(40, bounds, mulberry32(9), config, layout);
    const inBox = (s, b) => s.homeX > b.x && s.homeX < b.x + b.w && s.homeY > b.y && s.homeY < b.y + b.h;
    expect(specs.filter((s) => inBox(s, avoid)).length).toBe(0);
    const corridor = corridorBox(config, bounds);
    const inCorridor = specs.filter((s) => inBox(s, corridor)).length;
    expect(inCorridor / specs.length).toBeLessThan(0.15);
  });

  it('clusters members: most specs sit within colony spread of a colony anchor', () => {
    const specs = createColonySpecs(40, bounds, mulberry32(13), config, null);
    const byColony = new Map();
    for (const s of specs) {
      if (!byColony.has(s.colony)) byColony.set(s.colony, []);
      byColony.get(s.colony).push(s);
    }
    expect(byColony.size).toBeGreaterThan(2);
    for (const members of byColony.values()) {
      const cx = members.reduce((a, s) => a + s.homeX, 0) / members.length;
      const cy = members.reduce((a, s) => a + s.homeY, 0) / members.length;
      const near = members.filter((s) => Math.hypot(s.homeX - cx, s.homeY - cy) < config.colonies.spread * 2.5);
      expect(near.length / members.length).toBeGreaterThan(0.7);
    }
  });

  it('mixes mature and young pad scales', () => {
    const specs = createColonySpecs(40, bounds, mulberry32(21), config, null);
    const scales = specs.filter((s) => s.role === 'pad').map((s) => s.scale);
    expect(Math.max(...scales) / Math.min(...scales)).toBeGreaterThan(1.6);
  });
});

describe('stepFlowerSpec with a water field', () => {
  it('takes bobOffset from the field height instead of the sine', () => {
    const spec = createFlowerSpecs(1, { width: 500, height: 500 }, mulberry32(3), config)[0];
    const field = { heightAt: () => 4.25 };
    stepFlowerSpec(spec, 0.016, 1.0, config, field);
    expect(spec.bobOffset).toBe(4.25);
  });
});
