// Pure vertex math for pads flexing over the water: each vertex is
// displaced by how much the local slope differs from the pad center's
// slope, so a uniform swell translates (handled elsewhere via heave)
// while a wavefront crossing the pad genuinely bends it.
export function computeBentPositions(base, out, worldX, worldY, scale, slopeCenter, sampleSlope, bendPx) {
  // center of the base grid in local coords
  let cx = 0;
  let cy = 0;
  const n = base.length / 2;
  for (let i = 0; i < base.length; i += 2) {
    cx += base[i];
    cy += base[i + 1];
  }
  cx /= n;
  cy /= n;
  for (let i = 0; i < base.length; i += 2) {
    const wx = worldX + (base[i] - cx) * scale;
    const wy = worldY + (base[i + 1] - cy) * scale;
    const s = sampleSlope(wx, wy);
    out[i] = base[i] + (s.x - slopeCenter.x) * bendPx;
    out[i + 1] = base[i + 1] + (s.y - slopeCenter.y) * bendPx;
  }
  return out;
}
