import { describe, it, expect } from 'vitest';
import { createParticleSpecs, stepParticle } from '../src/scene/particleSpec.js';
import { mulberry32 } from '../src/util/rng.js';
import { config } from '../src/config.js';

const bounds = { width: 1000, height: 800 };

describe('createParticleSpecs', () => {
  it('creates count specs within bounds with size/alpha in range', () => {
    const specs = createParticleSpecs(25, bounds, mulberry32(5), config);
    expect(specs).toHaveLength(25);
    for (const s of specs) {
      expect(s.x).toBeGreaterThanOrEqual(0);
      expect(s.x).toBeLessThanOrEqual(bounds.width);
      expect(s.y).toBeGreaterThanOrEqual(0);
      expect(s.y).toBeLessThanOrEqual(bounds.height);
      expect(s.size).toBeGreaterThanOrEqual(config.particles.sizeMin);
      expect(s.size).toBeLessThanOrEqual(config.particles.sizeMax);
      expect(s.alpha).toBeGreaterThanOrEqual(config.particles.alphaMin);
      expect(s.alpha).toBeLessThanOrEqual(config.particles.alphaMax);
      expect(s.vy).toBeLessThan(0); // particles rise
    }
  });
});

describe('stepParticle', () => {
  const spec = () => ({
    x: 500, baseX: 500, y: 400, size: 2, alpha: 0.1,
    vy: -5, swayAmp: 6, swayFreq: 0.1, swayPhase: 0,
  });

  it('rises by vy * dtSec', () => {
    const p = spec();
    stepParticle(p, 0.5, 0, bounds);
    expect(p.y).toBeCloseTo(397.5, 5);
  });

  it('sways around baseX sinusoidally', () => {
    const p = spec();
    stepParticle(p, 0.016, 2.5, bounds); // sin(2π*0.1*2.5)=sin(π/2)=1
    expect(p.x).toBeCloseTo(506, 4);
  });

  it('wraps from the top back to below the bottom', () => {
    const p = spec();
    p.y = -25;
    stepParticle(p, 0.016, 0, bounds);
    expect(p.y).toBeGreaterThan(bounds.height);
  });
});
