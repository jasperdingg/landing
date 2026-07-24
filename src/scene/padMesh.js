import { Container, MeshPlane, Sprite, Texture } from 'pixi.js';
import { computeBentPositions } from './padBend.js';
import { spawnDroplet, stepDroplets } from './dropletSpec.js';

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

let dropTex = null;
function getDropletTexture() {
  if (dropTex) return dropTex;
  const size = 32;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(size * 0.38, size * 0.38, 1, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(255,255,255,0.95)');
  g.addColorStop(0.3, 'rgba(220,245,235,0.5)');
  g.addColorStop(1, 'rgba(200,235,225,0.08)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, size / 2 - 1, 0, Math.PI * 2);
  ctx.fill();
  dropTex = Texture.from(c);
  return dropTex;
}

// A lily pad that genuinely flexes over the water: a MeshPlane whose
// vertices ride the shared field. The wrapper Container keeps the same
// outward contract as a Sprite (x/y/rotation/scale + .texture stashed for
// the reflection pass).
export function createPadMesh(texture, cfg, rng, density = cfg.pads.mesh) {
  const mesh = new MeshPlane({
    texture,
    verticesX: density.verticesX,
    verticesY: density.verticesY,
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

  const dropletLayer = new Container();
  container.addChild(dropletLayer);
  const droplets = [];
  const startCount = Math.floor(rng() * (cfg.droplets.maxPerPad + 1));
  // pad-local radius in TEXTURE px (the layer lives inside the scaled container)
  const localR = Math.min(texture.width, texture.height) / 2;
  for (let i = 0; i < startCount; i++) droplets.push(spawnDroplet(rng, localR, cfg));
  const dropletSprites = [];

  const pad = {
    container, mesh, buffer, base, out, meniscus, glint,
    dropletLayer, droplets, dropletSprites, localR, rng,
  };
  // eager sync so the reduced-motion path (no ticker) still shows the
  // initial beads on first paint — zero slope/dt means pure sprite sync,
  // no physics motion, no wash-over spawn, no roll-off.
  updatePadDroplets(pad, { x: 0, y: 0 }, 0, cfg);
  return pad;
}

export function updatePadDroplets(pad, slopeCenter, dtSec, cfg) {
  stepDroplets(pad.droplets, slopeCenter, pad.localR, dtSec, cfg);
  // sync sprite pool to droplet list
  while (pad.dropletSprites.length < pad.droplets.length) {
    const sp = new Sprite(getDropletTexture());
    sp.anchor.set(0.5);
    pad.dropletLayer.addChild(sp);
    pad.dropletSprites.push(sp);
  }
  while (pad.dropletSprites.length > pad.droplets.length) {
    pad.dropletSprites.pop().destroy();
  }
  for (let i = 0; i < pad.droplets.length; i++) {
    const d = pad.droplets[i];
    const sp = pad.dropletSprites[i];
    sp.x = d.x;
    sp.y = d.y;
    sp.width = sp.height = d.r * 2;
  }
  // wash-over: a strong local disturbance beads new water on the pad
  if (Math.abs(slopeCenter.x) + Math.abs(slopeCenter.y) > 0.045
      && pad.droplets.length < cfg.droplets.maxPerPad
      && pad.rng() < cfg.droplets.washChance * dtSec * 10) {
    pad.droplets.push(spawnDroplet(pad.rng, pad.localR, cfg));
  }
}

export function updatePadMesh(pad, spec, field, cfg, dtSec) {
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

  updatePadDroplets(pad, slopeCenter, dtSec, cfg);
}
