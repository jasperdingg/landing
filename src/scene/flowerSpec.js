const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

function baseSpec(rng, cfg, depth, x, y, scale) {
  return {
    textureIndex: Math.floor(rng() * 1000000),
    depth,
    x,
    y,
    homeX: x,
    homeY: y,
    scale,
    // collision radius derived from on-screen size (PNGs have transparent margins)
    radius: cfg.flowers.sizePx * scale * cfg.flowers.collisionRadiusFactor,
    rotation: rng() * Math.PI * 2,
    spin: lerp(cfg.flowers.spin.min, cfg.flowers.spin.max, rng()),
    vx: 0,
    vy: 0,
    bobAmp: lerp(cfg.flowers.bob.ampMin, cfg.flowers.bob.ampMax, rng()),
    bobFreq: lerp(cfg.flowers.bob.freqMin, cfg.flowers.bob.freqMax, rng()),
    bobPhase: rng() * Math.PI * 2,
    bobOffset: 0,
  };
}

const inBox = (x, y, box) => box && x > box.x && x < box.x + box.w && y > box.y && y < box.y + box.h;
const boxesOf = (layout) => (layout && layout.avoid ? [].concat(layout.avoid) : []);
const inAnyBox = (x, y, boxes) => boxes.some((b) => inBox(x, y, b));

// layout (optional): { points, textureIndices, sizePx, radius, avoid }
// — points become pinned homes for small "letter blossoms" spelling the name;
//   ambient flora homes are kept outside the `avoid` box.
export function createFlowerSpecs(count, bounds, rng, cfg, layout = null) {
  const letters = [];
  if (layout && layout.points) {
    for (const p of layout.points) {
      const s = baseSpec(rng, cfg, 2, p.x, p.y, lerp(0.92, 1.08, rng()));
      s.letter = true;
      s.sizePx = layout.sizePx;
      s.radius = layout.radius;
      s.homeStiffness = 11; // letters re-form faster than ambient flora
      s.textureIndex = layout.textureIndices[Math.floor(rng() * layout.textureIndices.length)];
      if (p.textureIndex !== undefined) s.textureIndex = p.textureIndex;
      s.bobAmp = lerp(0.4, 1.2, rng());
      s.spin = lerp(cfg.flowers.spin.min, cfg.flowers.spin.max, rng()) * 0.6;
      letters.push(s);
    }
  }

  const avoidBoxes = boxesOf(layout);
  const ambient = [];
  const layers = cfg.flowers.depthLayers;
  for (let i = 0; i < count; i++) {
    const depth = i % layers;
    const scale = cfg.flowers.scaleByDepth[depth] * lerp(0.9, 1.1, rng());
    let x = rng() * bounds.width;
    let y = rng() * bounds.height;
    for (let tries = 0; tries < 24 && inAnyBox(x, y, avoidBoxes); tries++) {
      x = rng() * bounds.width;
      y = rng() * bounds.height;
    }
    ambient.push(baseSpec(rng, cfg, depth, x, y, scale));
  }
  // Relax the ambient flora into non-overlapping rest positions (letter homes
  // stay pinned exactly on the letterforms), then pin ambient homes there.
  for (let r = 0; r < 12; r++) {
    resolveFlowerCollisions(ambient, cfg);
    for (const s of ambient) {
      s.x = clamp(s.x, s.radius, bounds.width - s.radius);
      s.y = clamp(s.y, s.radius, bounds.height - s.radius);
      for (const box of avoidBoxes) {
        if (inBox(s.x, s.y, box)) {
          // nudged into a reserved zone during relaxation — push back out
          const cx = box.x + box.w / 2;
          s.x = s.x < cx ? box.x - s.radius : box.x + box.w + s.radius;
          s.x = clamp(s.x, s.radius, bounds.width - s.radius);
          break;
        }
      }
      s.vx = 0;
      s.vy = 0;
    }
  }
  for (const s of ambient) {
    s.homeX = s.x;
    s.homeY = s.y;
  }
  return [...letters, ...ambient];
}

// Colony spawner: pads cluster around shared anchors like real waterlily
// colonies; blooms/ferns ride along as satellites. Same contract as
// createFlowerSpecs (letters first, then ambient with pinned homes) plus
// `role` ('pad' | 'flora') and `colony` (anchor index) on each ambient spec.
export function createColonySpecs(count, bounds, rng, cfg, layout = null) {
  const letters = layout && layout.points ? createFlowerSpecs(0, bounds, rng, cfg, layout) : [];

  const avoidBoxes = boxesOf(layout);
  const corridor = {
    x: 0,
    y: bounds.height * cfg.colonies.corridorY,
    w: bounds.width,
    h: bounds.height * cfg.colonies.corridorH,
  };
  const anchorCount = Math.max(3, Math.round(count / cfg.colonies.padsPerColony));
  const anchors = [];
  while (anchors.length < anchorCount) {
    const x = bounds.width * (0.06 + rng() * 0.88);
    const y = bounds.height * (0.06 + rng() * 0.88);
    if (inAnyBox(x, y, avoidBoxes)) continue;
    if (inBox(x, y, corridor) && rng() < cfg.colonies.corridorKeep) continue;
    anchors.push({ x, y });
  }

  // gaussian-ish offset from two uniform rolls
  const gauss = () => (rng() + rng() - 1) * cfg.colonies.spread * 1.6;

  const ambient = [];
  const layers = cfg.flowers.depthLayers;
  for (let i = 0; i < count; i++) {
    const colony = i % anchorCount;
    const a = anchors[colony];
    const depth = i % layers;
    const isFlora = rng() < cfg.colonies.floraShare;
    const young = !isFlora && rng() < cfg.colonies.youngShare;
    const range = isFlora
      ? [0.55, 0.85]
      : young ? cfg.colonies.youngScale : cfg.colonies.matureScale;
    const scale = cfg.flowers.scaleByDepth[depth] * lerp(range[0], range[1], rng());
    // Per-spec corridor tolerance: ~15% are corridor-tolerant (corridorOk=true)
    const corridorOk = rng() >= cfg.colonies.corridorKeep;
    let x = a.x + gauss();
    let y = a.y + gauss();
    for (let tries = 0; tries < 24 && (inAnyBox(x, y, avoidBoxes) || (inBox(x, y, corridor) && !corridorOk)); tries++) {
      x = a.x + gauss();
      y = a.y + gauss();
    }
    x = clamp(x, 40, bounds.width - 40);
    y = clamp(y, 40, bounds.height - 40);
    const s = baseSpec(rng, cfg, depth, x, y, scale);
    s.role = isFlora ? 'flora' : 'pad';
    s.colony = colony;
    s.corridorOk = corridorOk;
    ambient.push(s);
  }

  // Relax into non-overlapping rest positions and pin homes — same recipe
  // as createFlowerSpecs so the tether spring works identically.
  for (let r = 0; r < 12; r++) {
    resolveFlowerCollisions(ambient, cfg);
    for (const s of ambient) {
      s.x = clamp(s.x, s.radius, bounds.width - s.radius);
      s.y = clamp(s.y, s.radius, bounds.height - s.radius);
      for (const box of avoidBoxes) {
        if (inBox(s.x, s.y, box)) {
          const cx = box.x + box.w / 2;
          s.x = s.x < cx ? box.x - s.radius : box.x + box.w + s.radius;
          s.x = clamp(s.x, s.radius, bounds.width - s.radius);
          break;
        }
      }
      // Evict from corridor only if spec is corridor-intolerant
      if (!s.corridorOk && inBox(s.x, s.y, corridor)) {
        const cy = corridor.y + corridor.h / 2;
        s.y = s.y < cy ? corridor.y - s.radius : corridor.y + corridor.h + s.radius;
        s.y = clamp(s.y, s.radius, bounds.height - s.radius);
      }
      s.vx = 0;
      s.vy = 0;
    }
  }
  for (const s of ambient) {
    s.homeX = s.x;
    s.homeY = s.y;
  }
  return [...letters, ...ambient];
}

export function stepFlowerSpec(spec, dtSec, timeSec, cfg, field = null) {
  // Damped spring pulling the flower back toward its home position.
  const k = spec.homeStiffness || cfg.flowers.homeStiffness;
  const damp = Math.min(1, cfg.flowers.homeDamping * dtSec);
  spec.vx += (spec.homeX - spec.x) * k * dtSec;
  spec.vy += (spec.homeY - spec.y) * k * dtSec;
  spec.vx -= spec.vx * damp;
  spec.vy -= spec.vy * damp;

  spec.x += spec.vx * dtSec;
  spec.y += spec.vy * dtSec;

  spec.rotation += spec.spin * dtSec;
  spec.bobOffset = field
    ? field.heightAt(spec.x, spec.y)
    : spec.bobAmp * Math.sin(2 * Math.PI * spec.bobFreq * timeSec + spec.bobPhase);
  return spec;
}

// Keep flowers from overlapping: push overlapping pairs apart (position) and
// add a small velocity impulse so they "bounce" off each other. Pure — mutates
// the specs' x/y/vx/vy in place. O(n^2), fine for the flower counts we use.
export function resolveFlowerCollisions(specs, cfg) {
  const iterations = cfg.flowers.collisionIterations;
  const bounce = cfg.flowers.bounce;
  // anchored flora (link pads) is "heavier": it yields far less in collisions
  const massOf = (s) => (s.letter ? 5 : 1);
  for (let it = 0; it < iterations; it++) {
    for (let i = 0; i < specs.length; i++) {
      const a = specs[i];
      for (let j = i + 1; j < specs.length; j++) {
        const b = specs[j];
        let dx = b.x - a.x;
        let dy = b.y - a.y;
        const min = a.radius + b.radius;
        let dist = Math.hypot(dx, dy);
        if (dist === 0) {
          // exactly coincident: separate deterministically along x
          dx = min;
          dy = 0;
          dist = min;
        }
        if (dist < min) {
          const overlap = min - dist;
          const nx = dx / dist;
          const ny = dy / dist;
          const ma = massOf(a);
          const mb = massOf(b);
          const aShare = mb / (ma + mb);
          const bShare = ma / (ma + mb);
          a.x -= nx * overlap * aShare;
          a.y -= ny * overlap * aShare;
          b.x += nx * overlap * bShare;
          b.y += ny * overlap * bShare;
          const impulse = bounce * overlap * 2;
          a.vx -= nx * impulse * aShare;
          a.vy -= ny * impulse * aShare;
          b.vx += nx * impulse * bShare;
          b.vy += ny * impulse * bShare;
        }
      }
    }
  }
  return specs;
}
