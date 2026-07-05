import { Sprite, DisplacementFilter } from 'pixi.js';
import { createCloudNoiseTexture } from './noise.js';

export function createAmbientDisplacement(app, cfg) {
  const sprite = new Sprite(createCloudNoiseTexture(256));
  sprite.width = app.screen.width * 1.5;
  sprite.height = app.screen.height * 1.5;
  sprite.renderable = false; // its texture drives displacement; it must not draw
  app.stage.addChild(sprite); // added so its transform stays valid
  const filter = new DisplacementFilter({ sprite, scale: cfg.ripples.ambientScale });
  return { sprite, filter };
}

export function stepAmbientDisplacement(sys, dtSec, cfg) {
  const wrapX = sys.sprite.width / 3;
  const wrapY = sys.sprite.height / 3;
  sys.sprite.x = (sys.sprite.x + cfg.ripples.ambientSpeed.x * dtSec) % wrapX;
  sys.sprite.y = (sys.sprite.y + cfg.ripples.ambientSpeed.y * dtSec) % wrapY;
}
