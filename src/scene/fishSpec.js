const TWO_PI = Math.PI * 2;
const lerp = (a, b, t) => a + (b - a) * t;

export function createFishState() {
  return {
    phase: 'idle',
    timer: 0.6,
    x: -9999,
    y: -9999,
    heading: 0,
    speed: 0,
    speedTarget: 0,
    burstTimer: 0,
    wagPhase: 0,
    turnBias: 0,
    wanderPhase: 0,
    entered: false,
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
  state.speedTarget = state.speed;
  state.burstTimer = lerp(cfg.fish.burstIntervalMin, cfg.fish.burstIntervalMax, rand());
  state.turnBias = (rand() - 0.5) * 2 * cfg.fish.turnBiasMax;
  state.wanderPhase = rand() * TWO_PI;
  state.phase = 'swim';
  state.timer = lerp(cfg.fish.cruiseMin, cfg.fish.cruiseMax, rand());
  state.entered = false;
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
    // soft wall: once inside, steer back toward the interior near the edges
    // so the visit lasts the whole cruise instead of clipping out early
    if (state.entered) {
      const wall = cfg.fish.wallDist;
      const dEdge = Math.min(state.x, state.y, bounds.width - state.x, bounds.height - state.y);
      if (dEdge < wall) {
        const desired = Math.atan2(bounds.height / 2 - state.y, bounds.width / 2 - state.x);
        let diff = desired - state.heading;
        while (diff > Math.PI) diff -= TWO_PI;
        while (diff < -Math.PI) diff += TWO_PI;
        const urgency = 1 - Math.max(0, dEdge) / wall;
        state.heading += Math.max(-1, Math.min(1, diff)) * cfg.fish.wallTurnRate * urgency * dtSec;
      }
    }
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

  // liveliness: occasional darts — retarget speed on a random cadence and
  // ease toward it, so the fish surges and coasts instead of gliding flatly
  state.burstTimer -= dtSec;
  if (state.burstTimer <= 0) {
    const dart = rand() < cfg.fish.burstChance;
    state.speedTarget = dart
      ? cfg.fish.speedMax * cfg.fish.burstFactor
      : lerp(cfg.fish.speedMin, cfg.fish.speedMax, rand());
    state.burstTimer = lerp(cfg.fish.burstIntervalMin, cfg.fish.burstIntervalMax, rand());
  }
  const dv = state.speedTarget - state.speed;
  const maxStep = cfg.fish.accel * dtSec;
  state.speed += Math.max(-maxStep, Math.min(maxStep, dv));

  state.x += Math.cos(state.heading) * state.speed * dtSec;
  state.y += Math.sin(state.heading) * state.speed * dtSec;
  state.wagPhase += (cfg.fish.wagBase + state.speed * cfg.fish.wagPerSpeed) * dtSec;

  if (distOutside(state, bounds) === 0) state.entered = true;

  // Only count as "left" once the fish has actually been on screen (or its
  // cruise expired) — otherwise a meander near the entry edge ends the visit
  // before it ever arrives.
  if ((state.entered || state.timer <= 0) && distOutside(state, bounds) > cfg.fish.margin * 1.3) {
    state.phase = 'idle';
    state.timer = lerp(cfg.fish.cooldownMin, cfg.fish.cooldownMax, rand());
  }
  return state;
}
