import { describe, it, expect } from 'vitest';
import { createFeedState, stepFeed, feedVisual } from '../src/scene/feedSpec.js';
import { createFishState, spawnFish } from '../src/scene/fishSpec.js';
import { mulberry32 } from '../src/util/rng.js';
import { config } from '../src/config.js';

const bounds = { width: 1200, height: 800 };

function swimmingFish(rand) {
  const s = createFishState();
  spawnFish(s, bounds, config, rand);
  s.x = 600; s.y = 400;
  return s;
}

describe('feed events', () => {
  it('waits, then approaches a target inside the corridor', () => {
    const rand = mulberry32(7);
    const fish = swimmingFish(rand);
    const feed = createFeedState();
    feed.timer = 0.01;
    stepFeed(feed, fish, bounds, 0.02, config, rand);
    expect(feed.phase).toBe('approach');
    expect(feed.targetY).toBeGreaterThanOrEqual(bounds.height * config.colonies.corridorY);
    expect(feed.targetY).toBeLessThanOrEqual(bounds.height * (config.colonies.corridorY + config.colonies.corridorH));
  });

  it('rises at the target, gulps with ripple rings, then sinks back to wait', () => {
    const rand = mulberry32(11);
    const fish = swimmingFish(rand);
    const feed = createFeedState();
    feed.phase = 'approach';
    feed.targetX = fish.x; feed.targetY = fish.y; // already there
    let ringCount = 0;
    let sawRise = false;
    for (let i = 0; i < 2000 && !(feed.phase === 'wait' && i > 5); i++) {
      const out = stepFeed(feed, fish, bounds, 1 / 60, config, rand);
      ringCount += out.ripples.length;
      if (feed.phase === 'rise') sawRise = true;
    }
    expect(sawRise).toBe(true);
    expect(ringCount).toBe(config.feed.rings);
    expect(feed.phase).toBe('wait');
    expect(feed.timer).toBeGreaterThan(0);
  });

  it('feedVisual peaks during the gulp and is zero while waiting', () => {
    const feed = createFeedState();
    expect(feedVisual(feed).scaleBoost).toBe(0);
    feed.phase = 'gulp'; feed.t = 1;
    expect(feedVisual(feed).scaleBoost).toBeGreaterThan(0);
  });
});
