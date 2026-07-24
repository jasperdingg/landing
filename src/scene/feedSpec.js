// Koi surface feeding: a small state machine layered over the swim phase.
// Pure — mutates the fish's heading/speed targets, returns ripple requests.
const lerp = (a, b, t) => a + (b - a) * t;

export function createFeedState() {
  return { phase: 'wait', timer: 10, t: 0, targetX: 0, targetY: 0, ringTimer: 0, ringsLeft: 0, elapsed: 0 };
}

export function stepFeed(feed, fish, bounds, dtSec, cfg, rand) {
  const out = { ripples: [], bulgeBoost: 1 };
  if (feed.phase === 'wait') {
    feed.timer -= dtSec;
    if (feed.timer <= 0 && fish.phase === 'swim') {
      feed.targetX = bounds.width * (0.2 + rand() * 0.6);
      feed.targetY = bounds.height * (cfg.colonies.corridorY + rand() * cfg.colonies.corridorH);
      feed.phase = 'approach';
      feed.elapsed = 0;
    }
    return out;
  }
  if (fish.phase !== 'swim') { // fish left mid-event: abort cleanly
    feed.phase = 'wait';
    feed.timer = lerp(cfg.feed.intervalMin, cfg.feed.intervalMax, rand());
    feed.t = 0;
    return out;
  }
  if (feed.phase === 'approach') {
    feed.elapsed += dtSec;
    const dx = feed.targetX - fish.x;
    const dy = feed.targetY - fish.y;
    const dist = Math.hypot(dx, dy);
    fish.speedTarget = cfg.feed.approachSpeed;
    fish.timer = Math.max(fish.timer, 4); // don't wander off to exit mid-approach
    const desired = Math.atan2(dy, dx);
    let diff = desired - fish.heading;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    fish.heading += Math.max(-1.4, Math.min(1.4, diff * 3)) * dtSec;
    if (dist < cfg.feed.arriveDist) {
      feed.phase = 'rise';
      feed.t = 0;
    } else if (feed.elapsed > cfg.feed.approachTimeout) {
      feed.phase = 'wait';
      feed.timer = lerp(cfg.feed.intervalMin, cfg.feed.intervalMax, rand());
    }
  } else if (feed.phase === 'rise') {
    fish.speedTarget = 12; // hovering
    feed.t = Math.min(1, feed.t + dtSec / cfg.feed.riseSec);
    if (feed.t >= 1) {
      feed.phase = 'gulp';
      feed.ringsLeft = cfg.feed.rings;
      feed.ringTimer = 0;
      feed.elapsed = 0;
    }
  } else if (feed.phase === 'gulp') {
    out.bulgeBoost = cfg.feed.bulgeBoost;
    feed.elapsed += dtSec;
    feed.ringTimer -= dtSec;
    if (feed.ringsLeft > 0 && feed.ringTimer <= 0) {
      out.ripples.push({ x: fish.x, y: fish.y });
      feed.ringsLeft -= 1;
      feed.ringTimer = cfg.feed.ringGapSec;
    }
    if (feed.elapsed >= cfg.feed.gulpSec && feed.ringsLeft <= 0) feed.phase = 'sink';
  } else if (feed.phase === 'sink') {
    feed.t = Math.max(0, feed.t - dtSec / cfg.feed.sinkSec);
    if (feed.t <= 0) {
      feed.phase = 'wait';
      feed.timer = lerp(cfg.feed.intervalMin, cfg.feed.intervalMax, rand());
      fish.speedTarget = lerp(cfg.fish.speedMin, cfg.fish.speedMax, rand());
    }
  }
  return out;
}

// visual boost for the sprite: 0 idle, 1 at full rise/gulp
export function feedVisual(feed) {
  const up = feed.phase === 'rise' || feed.phase === 'gulp' || feed.phase === 'sink' ? feed.t : 0;
  return { scaleBoost: up, alphaBoost: up };
}
