import { Assets, Sprite, Graphics } from 'pixi.js';

const PLACEHOLDER_PALETTE = ['#ff8fb1', '#ffd166', '#f7f7ff', '#c792ea', '#ff6b6b', '#fca5f1'];

function createPlaceholderTextures(app, count) {
  const textures = [];
  for (let i = 0; i < count; i++) {
    const g = new Graphics();
    const petals = 6 + (i % 3);
    const color = PLACEHOLDER_PALETTE[i % PLACEHOLDER_PALETTE.length];
    for (let p = 0; p < petals; p++) {
      const a = (p / petals) * Math.PI * 2;
      g.ellipse(Math.cos(a) * 26, Math.sin(a) * 26, 16, 26).fill({ color, alpha: 0.95 });
    }
    g.circle(0, 0, 16).fill('#ffcf33');
    textures.push(app.renderer.generateTexture({ target: g, antialias: true }));
    g.destroy();
  }
  return textures;
}

export async function loadFlowerTextures(app, cfg) {
  const base = import.meta.env.BASE_URL;
  let names = [];
  try {
    const res = await fetch(`${base}flowers/flowers.json`);
    if (res.ok) names = await res.json();
  } catch {
    names = [];
  }
  if (!names.length) {
    const textures = createPlaceholderTextures(app, 6);
    return { textures, names: textures.map((_, i) => `placeholder-${i}`) };
  }
  const loaded = await Promise.all(
    names.map((n) => Assets.load(`${base}flowers/${encodeURIComponent(n)}`).catch(() => null)),
  );
  const okNames = names.filter((_, i) => loaded[i]);
  const ok = loaded.filter(Boolean);
  if (!ok.length) {
    const textures = createPlaceholderTextures(app, 6);
    return { textures, names: textures.map((_, i) => `placeholder-${i}`) };
  }
  return { textures: ok, names: okNames };
}

export function renderFlowerField(specs, textures, layers, cfg, names = null, makePad = null) {
  const isPadName = (n) => n.startsWith('lilypad') || n.startsWith('rimpad');
  const padIdx = names ? names.map((n, i) => (isPadName(n) ? i : -1)).filter((i) => i >= 0) : null;
  const floraIdx = names ? names.map((n, i) => (!isPadName(n) ? i : -1)).filter((i) => i >= 0) : null;
  const sprites = [];
  for (const spec of specs) {
    let texIndex = spec.textureIndex % textures.length;
    if (!spec.letter && names && padIdx.length && floraIdx.length) {
      const pool = spec.role === 'flora' ? floraIdx : padIdx;
      texIndex = pool[spec.textureIndex % pool.length];
    }
    const tex = textures[texIndex];
    let sp;
    if (makePad && !spec.letter && spec.role === 'pad') {
      const padObj = makePad(tex);
      sp = padObj.container;
      sp.padMesh = padObj; // updater finds mesh data here
      padObj.mesh.tint = cfg.flowers.tintByDepth[spec.depth];
    } else {
      sp = new Sprite(tex);
      sp.anchor.set(0.5);
      sp.tint = cfg.flowers.tintByDepth[spec.depth];
    }
    const targetPx = (spec.sizePx || cfg.flowers.sizePx) * spec.scale;
    sp.scale.set(targetPx / Math.max(tex.width, tex.height));
    sp.alpha = cfg.flowers.alphaByDepth[spec.depth];
    layers[spec.depth].addChild(sp);
    sprites.push(sp);
  }
  return sprites;
}

export function updateFlowerSprites(sprites, specs) {
  for (let i = 0; i < sprites.length; i++) {
    const sp = sprites[i];
    const spec = specs[i];
    sp.x = spec.x;
    sp.y = spec.y + spec.bobOffset;
    sp.rotation = spec.rotation;
  }
}
