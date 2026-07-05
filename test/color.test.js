import { describe, it, expect } from 'vitest';
import { hexWithAlpha } from '../src/util/color.js';

describe('hexWithAlpha', () => {
  it('converts #rrggbb + alpha to an rgba() string', () => {
    expect(hexWithAlpha('#ffffff', 0.5)).toBe('rgba(255, 255, 255, 0.5)');
    expect(hexWithAlpha('#000000', 0)).toBe('rgba(0, 0, 0, 0)');
    expect(hexWithAlpha('#4aa8e0', 1)).toBe('rgba(74, 168, 224, 1)');
  });
});
