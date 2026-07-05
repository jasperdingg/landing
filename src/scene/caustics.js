import { TilingSprite } from 'pixi.js';
import { createCloudNoiseTexture } from './noise.js';

export function createCaustics(app, cfg) {
  const sprite = new TilingSprite({
    texture: createCloudNoiseTexture(256),
    width: app.screen.width,
    height: app.screen.height,
  });
  sprite.alpha = cfg.caustics.alpha;
  sprite.blendMode = cfg.caustics.blend;
  sprite.tileScale.set(cfg.caustics.scale);
  return sprite;
}

export function stepCaustics(sprite, dtSec, cfg) {
  sprite.tilePosition.x += cfg.caustics.speedX * 60 * dtSec;
  sprite.tilePosition.y += cfg.caustics.speedY * 60 * dtSec;
}
