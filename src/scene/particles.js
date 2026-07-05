import { Container, Graphics } from 'pixi.js';

export function createParticles(app, specs, cfg) {
  const container = new Container();
  const sprites = [];
  for (const spec of specs) {
    const g = new Graphics().circle(0, 0, spec.size).fill(cfg.particles.color);
    g.alpha = spec.alpha;
    g.blendMode = 'add';
    container.addChild(g);
    sprites.push(g);
  }
  return { container, sprites };
}

export function updateParticles(sprites, specs) {
  for (let i = 0; i < sprites.length; i++) {
    sprites[i].x = specs[i].x;
    sprites[i].y = specs[i].y;
  }
}
