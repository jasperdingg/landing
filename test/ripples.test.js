import { describe, it, expect } from 'vitest';
import { spawnRipple, stepRipples, rippleRadius, rippleAlpha } from '../src/input/ripples.js';
import { config } from '../src/config.js';

describe('ripples', () => {
  it('spawns a ripple at age 0 with the configured life', () => {
    const r = spawnRipple(5, 8, config);
    expect(r).toMatchObject({ x: 5, y: 8, age: 0, life: config.ripples.ring.life });
  });

  it('ages ripples and culls expired ones', () => {
    const started = [spawnRipple(0, 0, config)];
    const stepped = stepRipples(started, config.ripples.ring.life + 0.01, config);
    expect(stepped).toHaveLength(0);
  });

  it('grows radius with age and fades alpha to 0 at end of life', () => {
    const r = { x: 0, y: 0, age: config.ripples.ring.life / 2, life: config.ripples.ring.life };
    expect(rippleRadius(r, config)).toBeCloseTo((config.ripples.ring.life / 2) * config.ripples.ring.speed, 5);
    const dead = { x: 0, y: 0, age: config.ripples.ring.life, life: config.ripples.ring.life };
    expect(rippleAlpha(dead, config)).toBe(0);
  });

  it('caps the number of stored ripples', () => {
    let list = [];
    for (let i = 0; i < config.ripples.maxRipples + 20; i++) list.push(spawnRipple(i, i, config));
    list = stepRipples(list, 0.001, config);
    expect(list.length).toBeLessThanOrEqual(config.ripples.maxRipples);
  });
});

describe('ripple seeds', () => {
  it('every spawned ripple carries a distinct stable seed', () => {
    const a = spawnRipple(1, 2, config);
    const b = spawnRipple(3, 4, config);
    expect(typeof a.seed).toBe('number');
    expect(a.seed).not.toBe(b.seed);
    // stepping preserves the seed
    const stepped = stepRipples([a], 0.1, config)[0];
    expect(stepped.seed).toBe(a.seed);
  });
});
