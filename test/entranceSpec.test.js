import { describe, it, expect } from 'vitest';
import { entrancePhases, padReveal } from '../src/scene/entranceSpec.js';
import { config } from '../src/config.js';

describe('entrance', () => {
  it('starts dark and nameless, ends bright and done', () => {
    const start = entrancePhases(0, config);
    expect(start.cover).toBe(1);
    expect(start.name).toBe(0);
    const end = entrancePhases(config.entrance.duration + 0.01, config);
    expect(end.cover).toBe(0);
    expect(end.rays).toBe(1);
    expect(end.name).toBe(1);
    expect(end.done).toBe(true);
  });

  it('phases are monotonic within the timeline', () => {
    let prev = entrancePhases(0, config);
    for (let t = 0.1; t <= config.entrance.duration; t += 0.1) {
      const p = entrancePhases(t, config);
      expect(p.cover).toBeLessThanOrEqual(prev.cover + 1e-9);
      expect(p.rays).toBeGreaterThanOrEqual(prev.rays - 1e-9);
      expect(p.name).toBeGreaterThanOrEqual(prev.name - 1e-9);
      prev = p;
    }
  });

  it('pads reveal staggered: later indices lag, everyone finishes', () => {
    const mid = config.entrance.duration * 0.6;
    expect(padReveal(mid, 0, 40, config)).toBeGreaterThan(padReveal(mid, 39, 40, config));
    expect(padReveal(config.entrance.duration, 39, 40, config)).toBe(1);
  });
});
