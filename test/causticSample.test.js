import { describe, it, expect } from 'vitest';
import { causticAt } from '../src/scene/causticSample.js';
import { config } from '../src/config.js';

describe('causticAt', () => {
  it('is deterministic and stays in [0, 1]', () => {
    for (let i = 0; i < 30; i++) {
      const u = (i * 37) % 100 / 100;
      const v = (i * 53) % 100 / 100;
      const a = causticAt(u, v, 12.5, config);
      const b = causticAt(u, v, 12.5, config);
      expect(a).toBe(b);
      expect(a).toBeGreaterThanOrEqual(0);
      expect(a).toBeLessThanOrEqual(1);
    }
  });

  it('varies over time (the light actually moves)', () => {
    const samples = new Set();
    for (let t = 0; t < 20; t += 2.5) {
      samples.add(causticAt(0.4, 0.35, t, config).toFixed(4));
    }
    expect(samples.size).toBeGreaterThan(4);
  });
});
