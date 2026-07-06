// CPU mirror of the pond shader's caustic field (same hash/noise/fbm math),
// so scene elements can react to the actual light patterns crossing the
// water. Pure — no pixi — and cheap enough to sample a few points per frame.

function hash2(x, y) {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function noise2(x, y) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy);
  const b = hash2(ix + 1, iy);
  const c = hash2(ix, iy + 1);
  const d = hash2(ix + 1, iy + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function fbm2(x, y) {
  let v = 0;
  let amp = 0.5;
  let px = x;
  let py = y;
  for (let i = 0; i < 4; i++) {
    v += amp * noise2(px, py);
    px *= 2.03;
    py *= 2.03;
    amp *= 0.5;
  }
  return v;
}

// Same formula as pondWater.js's fragment shader: two drifting fbm fields,
// ridge-combined. u/v are normalized screen coords (0..1), time in seconds.
export function causticAt(u, v, time, cfg) {
  const t = time * cfg.pond.causticSpeed;
  const s = cfg.pond.causticScale;
  const n1 = fbm2(u * s + t, v * s - t * 0.7);
  const n2 = fbm2(u * s * 1.3 - t * 0.8, v * s * 1.3 - t);
  return Math.pow(1 - Math.abs(n1 - n2), 6);
}
