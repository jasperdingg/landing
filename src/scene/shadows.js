import { Container, Sprite, Texture } from 'pixi.js';

export function createShadowTexture(rgb = '0,0,0') {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, `rgba(${rgb},1)`);
  g.addColorStop(0.6, `rgba(${rgb},0.55)`);
  g.addColorStop(1, `rgba(${rgb},0)`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  return Texture.from(c);
}

export function createShadows(flowerSpecs, cfg) {
  const container = new Container();
  const texture = createShadowTexture();
  const sprites = [];
  for (const spec of flowerSpecs) {
    const sp = new Sprite(texture);
    sp.anchor.set(0.5);
    sp.alpha = cfg.shadow.alpha;
    container.addChild(sp);
    sprites.push(sp);
  }
  updateShadows(sprites, flowerSpecs, cfg);
  return { container, sprites };
}

export function updateShadows(sprites, flowerSpecs, cfg) {
  for (let i = 0; i < sprites.length; i++) {
    const sp = sprites[i];
    const spec = flowerSpecs[i];
    sp.x = spec.x;
    sp.y = spec.y + spec.bobOffset + cfg.shadow.offsetY;
    const d = spec.radius * 2 * cfg.shadow.scaleFactor;
    sp.width = d;
    sp.height = d * 0.6;
  }
}
