import { describe, it, expect } from 'vitest';
import { createFishState, spawnFish, stepFish } from '../src/scene/fishSpec.js';
import { mulberry32 } from '../src/util/rng.js';
import { config } from '../src/config.js';

const bounds = { width: 1200, height: 800 };

describe('createFishState', () => {
  it('starts idle and off-screen', () => {
    const s = createFishState();
    expect(s.phase).toBe('idle');
    expect(s.timer).toBeGreaterThan(0);
  });
});

describe('spawnFish', () => {
  it('spawns outside the bounds, heading toward the interior', () => {
    for (let seed = 1; seed <= 8; seed++) {
      const s = spawnFish(createFishState(), bounds, config, mulberry32(seed));
      const outside = s.x < 0 || s.x > bounds.width || s.y < 0 || s.y > bounds.height;
      expect(outside).toBe(true);
      // heading points at the interior: the straight-line path must enter
      // the bounds within a few seconds of travel (robust to speed tuning)
      let inside = false;
      for (let t = 0; t <= 8 && !inside; t += 0.25) {
        const px = s.x + Math.cos(s.heading) * s.speed * t;
        const py = s.y + Math.sin(s.heading) * s.speed * t;
        inside = px >= 0 && px <= bounds.width && py >= 0 && py <= bounds.height;
      }
      expect(inside).toBe(true);
      expect(s.phase).toBe('swim');
      expect(s.speed).toBeGreaterThanOrEqual(config.fish.speedMin);
      expect(s.speed).toBeLessThanOrEqual(config.fish.speedMax);
    }
  });
});

describe('stepFish', () => {
  it('idle counts down then spawns', () => {
    const s = createFishState();
    s.timer = 0.5;
    stepFish(s, 0.6, 0, bounds, config, mulberry32(3));
    expect(s.phase).toBe('swim');
  });

  it('advances roughly along heading while cruising', () => {
    const s = spawnFish(createFishState(), bounds, config, mulberry32(4));
    const x0 = s.x;
    const y0 = s.y;
    const h0 = s.heading;
    stepFish(s, 0.1, 0, bounds, config, mulberry32(5));
    const moved = Math.hypot(s.x - x0, s.y - y0);
    expect(moved).toBeCloseTo(s.speed * 0.1, 0);
    const moveAngle = Math.atan2(s.y - y0, s.x - x0);
    expect(Math.abs(moveAngle - h0)).toBeLessThan(0.2);
  });

  it('wagPhase advances faster at higher speed', () => {
    // burstTimer pinned high so neither fish retargets its speed mid-test
    const slow = { ...createFishState(), phase: 'swim', timer: 5, burstTimer: 99, speed: config.fish.speedMin, speedTarget: config.fish.speedMin, heading: 0, wagPhase: 0 };
    const fast = { ...createFishState(), phase: 'swim', timer: 5, burstTimer: 99, speed: config.fish.speedMax, speedTarget: config.fish.speedMax, heading: 0, wagPhase: 0 };
    slow.x = fast.x = 600; slow.y = fast.y = 400;
    stepFish(slow, 0.5, 0, bounds, config, mulberry32(6));
    stepFish(fast, 0.5, 0, bounds, config, mulberry32(6));
    expect(fast.wagPhase).toBeGreaterThan(slow.wagPhase);
  });

  it('darts: retargets speed when the burst timer expires and eases toward it', () => {
    const s = { ...createFishState(), phase: 'swim', timer: 5, burstTimer: 0.01, speed: config.fish.speedMin, speedTarget: config.fish.speedMin, heading: 0, wagPhase: 0, x: 600, y: 400 };
    stepFish(s, 0.1, 0, bounds, config, mulberry32(12));
    expect(s.burstTimer).toBeGreaterThan(0); // rescheduled
    expect(s.speedTarget).not.toBe(config.fish.speedMin); // retargeted
    // speed moves toward the target but is rate-limited by accel
    expect(Math.abs(s.speed - config.fish.speedMin)).toBeLessThanOrEqual(config.fish.accel * 0.1 + 1e-9);
  });

  it('does not end the visit near the entry edge before it has been on screen', () => {
    const s = spawnFish(createFishState(), bounds, config, mulberry32(9));
    // force it to face straight back out from where it spawned
    s.heading += Math.PI;
    s.timer = 10; // cruise still active
    // step a short while: it drifts further outside, but must NOT go idle
    for (let i = 0; i < 120; i++) stepFish(s, 1 / 60, i / 60, bounds, config, mulberry32(10));
    expect(s.phase).toBe('swim');
    expect(s.entered).toBe(false);
  });

  it('steers back toward the interior near an edge while cruising', () => {
    const s = { ...createFishState(), phase: 'swim', timer: 10, speed: 80, entered: true, heading: Math.PI, x: 40, y: 400, turnBias: 0, wanderPhase: 0 };
    // heading π = straight at the left edge; soft wall should bend it away
    for (let i = 0; i < 60; i++) stepFish(s, 1 / 60, i / 60, bounds, config, mulberry32(11));
    // after a second of wall steering it should no longer be aimed outward
    expect(Math.cos(s.heading)).toBeGreaterThan(-0.5);
    expect(s.phase).toBe('swim');
  });

  it('eventually leaves the screen and enters cooldown', () => {
    const s = spawnFish(createFishState(), bounds, config, mulberry32(7));
    const rand = mulberry32(8);
    let left = false;
    let t = 0;
    for (let i = 0; i < 6000 && !left; i++) {
      stepFish(s, 1 / 60, t, bounds, config, rand);
      t += 1 / 60;
      if (s.phase === 'idle') left = true;
    }
    expect(left).toBe(true);
    expect(s.timer).toBeGreaterThanOrEqual(config.fish.cooldownMin - 1e-9);
  });
});
