import { describe, it, expect } from 'vitest';
import { reflectionTransform } from '../src/scene/reflectionTransform.js';
import { config } from '../src/config.js';

describe('reflectionTransform', () => {
  const spec = { x: 300, y: 200, bobOffset: 4, radius: 70, rotation: 0.5 };

  it('places the reflection below the flower', () => {
    const t = reflectionTransform(spec, config);
    expect(t.x).toBe(300);
    expect(t.y).toBeCloseTo(200 + 4 + 70 * config.reflection.offsetFactor, 5);
  });

  it('mirrors rotation and uses configured alpha', () => {
    const t = reflectionTransform(spec, config);
    expect(t.rotation).toBeCloseTo(-0.5, 6);
    expect(t.alpha).toBe(config.reflection.alpha);
  });
});
