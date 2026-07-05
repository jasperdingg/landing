import { Container, Sprite, BlurFilter, Rectangle } from 'pixi.js';
import { reflectionTransform } from './reflectionTransform.js';

export function createReflections(app, flowerSprites, flowerSpecs, cfg) {
  const container = new Container();
  container.filters = [new BlurFilter({ strength: cfg.reflection.blur })];
  container.filterArea = new Rectangle(0, 0, app.screen.width, app.screen.height);
  const sprites = [];
  for (let i = 0; i < flowerSprites.length; i++) {
    const src = flowerSprites[i];
    const sp = new Sprite(src.texture);
    sp.anchor.set(0.5);
    sp.tint = cfg.reflection.tint;
    container.addChild(sp);
    sprites.push(sp);
  }
  updateReflections(sprites, flowerSprites, flowerSpecs, cfg);
  return { container, sprites };
}

export function updateReflections(sprites, flowerSprites, flowerSpecs, cfg) {
  for (let i = 0; i < sprites.length; i++) {
    const sp = sprites[i];
    const src = flowerSprites[i];
    const t = reflectionTransform(flowerSpecs[i], cfg);
    sp.x = t.x;
    sp.y = t.y;
    sp.rotation = t.rotation;
    sp.alpha = t.alpha;
    sp.scale.set(src.scale.x, -src.scale.y * cfg.reflection.scaleY);
  }
}
