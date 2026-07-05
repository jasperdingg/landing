import { describe, it, expect } from 'vitest';
import { waterGradientStops } from '../src/scene/gradient.js';
import { config } from '../src/config.js';

describe('waterGradientStops', () => {
  it('returns ascending offsets from 0 to 1 using the water colors', () => {
    const stops = waterGradientStops(config.water);
    expect(stops.map((s) => s.offset)).toEqual([0, 0.5, 1]);
    expect(stops[0].color).toBe(config.water.topColor);
    expect(stops[2].color).toBe(config.water.deepColor);
  });
});
