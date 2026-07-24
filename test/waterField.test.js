import { describe, it, expect } from 'vitest';
import { createWaterField } from '../src/scene/waterField.js';
import { config } from '../src/config.js';

describe('waterField ambient', () => {
  it('is deterministic for a given time and bounded by total ambient amplitude', () => {
    const f = createWaterField(config);
    f.update(3.7);
    const maxAmp = config.waterField.ambient.reduce((s, w) => s + w.amp, 0);
    for (let i = 0; i < 40; i++) {
      const x = (i * 173) % 1200;
      const y = (i * 97) % 800;
      const a = f.heightAt(x, y);
      expect(a).toBe(f.heightAt(x, y));
      expect(Math.abs(a)).toBeLessThanOrEqual(maxAmp + 1e-9);
    }
  });

  it('moves over time', () => {
    const f = createWaterField(config);
    const samples = new Set();
    for (let t = 0; t < 10; t += 1.3) {
      f.update(1.3);
      samples.add(f.heightAt(400, 300).toFixed(5));
    }
    expect(samples.size).toBeGreaterThan(4);
  });

  it('slopeAt matches the numerical derivative of heightAt', () => {
    const f = createWaterField(config);
    f.update(2.2);
    const e = config.waterField.slopeEpsilon;
    for (const [x, y] of [[100, 100], [640, 400], [900, 150]]) {
      const s = f.slopeAt(x, y);
      const nx = (f.heightAt(x + e, y) - f.heightAt(x - e, y)) / (2 * e);
      const ny = (f.heightAt(x, y + e) - f.heightAt(x, y - e)) / (2 * e);
      expect(s.x).toBeCloseTo(nx, 6);
      expect(s.y).toBeCloseTo(ny, 6);
    }
  });
});

describe('waterField ripples', () => {
  // zero out ambient so ripple contribution is isolated
  const flatCfg = {
    ...config,
    waterField: { ...config.waterField, ambient: [] },
  };

  it('peaks near the ring crest and is culled to zero far from it', () => {
    const f = createWaterField(flatCfg);
    const r = { x: 500, y: 400, age: 0.5, life: config.ripples.ring.life };
    f.setRipples([r]);
    const crest = 0.5 * config.ripples.ring.speed; // rippleRadius
    const atCrest = Math.abs(f.heightAt(500 + crest, 400));
    const farAway = Math.abs(f.heightAt(500 + crest + config.ripples.ring.thickness * 5, 400));
    expect(atCrest).toBeGreaterThan(0.5);
    expect(farAway).toBe(0);
  });

  it('a dead ripple (age >= life) contributes nothing', () => {
    const f = createWaterField(flatCfg);
    f.setRipples([{ x: 500, y: 400, age: config.ripples.ring.life, life: config.ripples.ring.life }]);
    const crest = config.ripples.ring.life * config.ripples.ring.speed;
    expect(f.heightAt(500 + crest, 400)).toBe(0);
  });
});
