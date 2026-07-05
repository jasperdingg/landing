import { describe, it, expect } from 'vitest';
import { config } from '../src/config.js';

describe('config', () => {
  it('exposes the required tunable groups', () => {
    for (const key of ['water', 'caustics', 'flowers', 'ripples', 'repulsion', 'vignette', 'motion']) {
      expect(config[key]).toBeTypeOf('object');
    }
  });

  it('has three depth layers with matching per-depth arrays', () => {
    const f = config.flowers;
    expect(f.depthLayers).toBe(3);
    for (const arr of [f.scaleByDepth, f.alphaByDepth, f.blurByDepth, f.tintByDepth]) {
      expect(arr).toHaveLength(f.depthLayers);
    }
  });
});
