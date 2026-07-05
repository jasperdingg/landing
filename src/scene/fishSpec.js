const TWO_PI = Math.PI * 2;
const lerp = (a, b, t) => a + (b - a) * t;

export function createFishState() {
  return {
    phase: 'idle',
    timer: 2,
    x: -9999,
    y: -9999,
    heading: 0,
    speed: 0,
    wagPhase: 0,
    turnBias: 0,
    wanderPhase: 0,
  };
}

export function spawnFish(state, bounds, cfg, rand) {
  const m = cfg.fish.margin;
  const edge = Math.floor(rand() * 4) % 4;
  const t = 0.15 + rand() * 0.7;
  if (edge === 0) { state.x = bounds.width * t; state.y = -m; }
  else if (edge === 1) { state.x = bounds.width + m; state.y = bounds.height * t; }
  else if (edge === 2) { state.x = bounds.width * t; state.y = bounds.height + m; }
  else { state.x = -m; state.y = bounds.height * t; }
  const ix = bounds.width * (0.25 + rand() * 0.5);
  const iy = bounds.height * (0.25 + rand() * 0.5);
  state.heading = Math.atan2(iy - state.y, ix - state.x);
  state.speed = lerp(cfg.fish.speedMin, cfg.fish.speedMax, rand());
  state.turnBias = (rand() - 0.5) * 2 * cfg.fish.turnBiasMax;
  state.wanderPhase = rand() * TWO_PI;
  state.phase = 'swim';
  state.timer = lerp(cfg.fish.cruiseMin, cfg.fish.cruiseMax, rand());
  return state;
}

function distOutside(state, bounds) {
  const dx = Math.max(-state.x, state.x - bounds.width, 0);
  const dy = Math.max(-state.y, state.y - bounds.height, 0);
  return Math.max(dx, dy);
}

export function stepFish(state, dtSec, timeSec, bounds, cfg, rand) {
  if (state.phase === 'idle') {
    state.timer -= dtSec;
    if (state.timer <= 0) spawnFish(state, bounds, cfg, rand);
    return state;
  }

  state.timer -= dtSec;
  if (state.timer > 0) {
    // cruising: gentle meander
    state.heading +=
      (state.turnBias + Math.sin(timeSec * cfg.fish.wanderFreq * TWO_PI + state.wanderPhase) * cfg.fish.wanderAmp) *
      dtSec;
  } else {
    // leaving: steer toward the nearest edge
    const cx = bounds.width / 2;
    const cy = bounds.height / 2;
    const exitHeading = Math.atan2(state.y - cy, state.x - cx);
    let diff = exitHeading - state.heading;
    while (diff > Math.PI) diff -= TWO_PI;
    while (diff < -Math.PI) diff += TWO_PI;
    state.heading += Math.max(-1, Math.min(1, diff)) * cfg.fish.exitTurnRate * dtSec;
  }

  state.x += Math.cos(state.heading) * state.speed * dtSec;
  state.y += Math.sin(state.heading) * state.speed * dtSec;
  state.wagPhase += (cfg.fish.wagBase + state.speed * cfg.fish.wagPerSpeed) * dtSec;

  if (distOutside(state, bounds) > cfg.fish.margin * 1.3) {
    state.phase = 'idle';
    state.timer = lerp(cfg.fish.cooldownMin, cfg.fish.cooldownMax, rand());
  }
  return state;
}
