import { Container, MeshPlane, Sprite, Texture } from 'pixi.js';
import { computeBentPositions } from './padBend.js';

// Canvas textures for pad layers (meniscus ring and specular glint)
let meniscusTex = null;
function getMeniscusTexture() {
  if (meniscusTex) return meniscusTex;
  const size = 128;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  // soft dark ring: transparent center, dark band at the rim, fading out
  const g = ctx.createRadialGradient(size / 2, size / 2, size * 0.3, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(1,10,7,0)');
  g.addColorStop(0.78, 'rgba(1,10,7,0.55)');
  g.addColorStop(1, 'rgba(1,10,7,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  meniscusTex = Texture.from(c);
  return meniscusTex;
}

let glintTex = null;
function getGlintTexture() {
  if (glintTex) return glintTex;
  const size = 128;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(235,255,244,0.9)');
  g.addColorStop(0.45, 'rgba(235,255,244,0.25)');
  g.addColorStop(1, 'rgba(235,255,244,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  glintTex = Texture.from(c);
  return glintTex;
}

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

  // Meniscus ring under the mesh
  const meniscus = new Sprite(getMeniscusTexture());
  meniscus.anchor.set(0.5);
  meniscus.width = texture.width * 1.12;
  meniscus.height = texture.height * 1.12;
  meniscus.alpha = cfg.pads.meniscusAlpha;
  container.addChildAt(meniscus, 0); // under the mesh

  container.addChild(mesh);

  // Specular glint above the mesh
  const glint = new Sprite(getGlintTexture());
  glint.anchor.set(0.5);
  glint.blendMode = 'add';
  glint.width = texture.width * 0.7;
  glint.height = texture.height * 0.7;
  glint.alpha = 0;
  container.addChild(glint);

  container.texture = texture; // reflections clone this
  const buffer = mesh.geometry.getBuffer('aPosition');
  const base = Float32Array.from(buffer.data);
  const out = new Float32Array(base.length);
  return { container, mesh, buffer, base, out, meniscus, glint, droplets: null };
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

  // waxy leaf catches the light when it tilts toward the beam
  const lx = Math.sin(cfg.shafts.angle);
  const ly = -Math.cos(cfg.shafts.angle);
  const facing = slopeCenter.x * lx + slopeCenter.y * ly;
  const target = Math.max(0, facing) * cfg.pads.glintGain;
  pad.glint.alpha += (Math.min(cfg.pads.glintMax, target) - pad.glint.alpha) * 0.25;
  pad.glint.x = -slopeCenter.x * 900 * 0.05;
  pad.glint.y = -slopeCenter.y * 900 * 0.05;
}
