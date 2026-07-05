import { describe, it, expect } from 'vitest';
import { hexWithAlpha, hexToRgb01 } from '../src/util/color.js';

describe('hexWithAlpha', () => {
  it('converts #rrggbb + alpha to an rgba() string', () => {
    expect(hexWithAlpha('#ffffff', 0.5)).toBe('rgba(255, 255, 255, 0.5)');
    expect(hexWithAlpha('#000000', 0)).toBe('rgba(0, 0, 0, 0)');
    expect(hexWithAlpha('#4aa8e0', 1)).toBe('rgba(74, 168, 224, 1)');
  });
});

describe('hexToRgb01', () => {
  it('converts #rrggbb to normalized rgb triple', () => {
    expect(hexToRgb01('#ffffff')).toEqual([1, 1, 1]);
    expect(hexToRgb01('#000000')).toEqual([0, 0, 0]);
    const [r, g, b] = hexToRgb01('#04160f');
    expect(r).toBeCloseTo(4 / 255, 6);
    expect(g).toBeCloseTo(22 / 255, 6);
    expect(b).toBeCloseTo(15 / 255, 6);
  });
});
