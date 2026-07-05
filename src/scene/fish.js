import { Assets, Container, Sprite } from 'pixi.js';

export async function loadFishTextures() {
  const base = import.meta.env.BASE_URL;
  const [body, tail] = await Promise.all([
    Assets.load(`${base}fish/goldfish-body.png`).catch(() => null),
    Assets.load(`${base}fish/goldfish-tail.png`).catch(() => null),
  ]);
  return body && tail ? { body, tail } : null;
}

export function createFish(textures, cfg) {
  const container = new Container();
  const body = new Sprite(textures.body);
  body.anchor.set(0.5, 0.42);
  const tail = new Sprite(textures.tail);
  tail.anchor.set(0.5, 0.06);

  const bodyLen = textures.body.height;
  const scale = (cfg.fish.sizePx * 0.62) / bodyLen;
  body.scale.set(scale);
  tail.scale.set(scale);
  tail.y = bodyLen * scale * 0.5;

  container.addChild(tail);
  container.addChild(body);
  container.alpha = cfg.fish.alpha;
  container.visible = false;
  return { container, body, tail };
}

export function updateFish(fish, state, cfg) {
  fish.container.visible = state.phase === 'swim';
  if (!fish.container.visible) return;
  fish.container.x = state.x;
  fish.container.y = state.y;
  fish.container.rotation = state.heading + Math.PI / 2;
  fish.tail.rotation = Math.sin(state.wagPhase) * cfg.fish.wagAmp;
  fish.body.rotation = Math.sin(state.wagPhase) * 0.07;
}
