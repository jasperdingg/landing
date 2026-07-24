import { Container, MeshPlane } from 'pixi.js';
import { computeBentPositions } from './padBend.js';

// A lily pad that genuinely flexes over the water: a MeshPlane whose
// vertices ride the shared field. The wrapper Container keeps the same
// outward contract as a Sprite (x/y/rotation/scale + .texture stashed for
// the reflection pass).
export function createPadMesh(texture, cfg) {
  const mesh = new MeshPlane({
    texture,
    verticesX: cfg.pads.mesh.verticesX,
    verticesY: cfg.pads.mesh.verticesY,
  });
  mesh.pivot.set(texture.width / 2, texture.height / 2);
  const container = new Container();
  container.addChild(mesh);
  container.texture = texture; // reflections clone this
  const buffer = mesh.geometry.getBuffer('aPosition');
  const base = Float32Array.from(buffer.data);
  const out = new Float32Array(base.length);
  return { container, mesh, buffer, base, out, glint: null, meniscus: null, droplets: null };
}

export function updatePadMesh(pad, spec, field, cfg) {
  const scale = pad.container.scale.x;
  const slopeCenter = field.slopeAt(spec.x, spec.y);
  computeBentPositions(
    pad.base, pad.out, spec.x, spec.y, scale, slopeCenter,
    (wx, wy) => field.slopeAt(wx, wy), cfg.pads.bendPx,
  );
  pad.buffer.data.set(pad.out);
  pad.buffer.update();
  const clampSkew = (v) => Math.max(-cfg.pads.maxSkew, Math.min(cfg.pads.maxSkew, v));
  pad.mesh.skew.set(clampSkew(slopeCenter.y * cfg.pads.skewFactor), clampSkew(slopeCenter.x * cfg.pads.skewFactor));
}
