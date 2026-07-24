import { describe, it, expect } from 'vitest';
import { spawnDroplet, stepDroplets } from '../src/scene/dropletSpec.js';
import { mulberry32 } from '../src/util/rng.js';
import { config } from '../src/config.js';

describe('droplets', () => {
  it('spawns inside the inner pad disc', () => {
    const rng = mulberry32(3);
    for (let i = 0; i < 20; i++) {
      const d = spawnDroplet(rng, 80, config);
      expect(Math.hypot(d.x, d.y)).toBeLessThanOrEqual(80 * 0.6 + 1e-9);
      expect(d.r).toBeGreaterThan(0);
    }
  });

  it('slides downhill under a constant slope', () => {
    const d = { x: 0, y: 0, r: 3, vx: 0, vy: 0 };
    const drops = [d];
    for (let i = 0; i < 30; i++) stepDroplets(drops, { x: 0.05, y: 0 }, 200, 1 / 60, config);
    expect(d.x).toBeGreaterThan(0.5);
    expect(Math.abs(d.y)).toBeLessThan(0.01);
  });

  it('merges touching droplets conserving volume', () => {
    const drops = [
      { x: 0, y: 0, r: 3, vx: 0, vy: 0 },
      { x: 4, y: 0, r: 3, vx: 0, vy: 0 },
    ];
    stepDroplets(drops, { x: 0, y: 0 }, 200, 1 / 60, config);
    expect(drops).toHaveLength(1);
    expect(drops[0].r).toBeCloseTo(Math.cbrt(27 + 27), 5);
  });

  it('rolls off the rim and reports the event', () => {
    const drops = [{ x: 78, y: 0, r: 3, vx: 40, vy: 0 }];
    const events = [];
    for (let i = 0; i < 60 && drops.length; i++) {
      events.push(...stepDroplets(drops, { x: 0.06, y: 0 }, 80, 1 / 60, config));
    }
    expect(drops).toHaveLength(0);
    expect(events).toHaveLength(1);
  });
});
