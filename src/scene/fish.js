import { Assets, Container, Sprite } from 'pixi.js';
import { createShadowTexture } from './shadows.js';

const VARIANTS = ['goldfish', 'shubunkin', 'benigoi', 'karasu', 'midnight', 'umbra'];

// Loads every fish variant whose body+tail both exist. Returns a map of
// variant -> { body, tail }, or null if none loaded (scene runs fishless).
export async function loadFishTextures() {
  const base = import.meta.env.BASE_URL;
  const out = {};
  for (const v of VARIANTS) {
    const [body, tail] = await Promise.all([
      Assets.load(`${base}fish/${v}-body.png`).catch(() => null),
      Assets.load(`${base}fish/${v}-tail.png`).catch(() => null),
    ]);
    if (body && tail) out[v] = { body, tail };
  }
  return Object.keys(out).length ? out : null;
}

export function createFish(textures, cfg, sizeScale = 1) {
  const container = new Container();
  const body = new Sprite(textures.body);
  body.anchor.set(0.5, 0.42);
  const tail = new Sprite(textures.tail);
  tail.anchor.set(0.5, 0.06);

  const bodyLen = textures.body.height;
  const scale = ((cfg.fish.sizePx * sizeScale) * 0.62) / bodyLen;
  body.scale.set(scale);
  tail.scale.set(scale);
  tail.y = bodyLen * scale * 0.5;

  // soft depth shadow beneath the fish grounds it in the water
  const shadow = new Sprite(createShadowTexture());
  shadow.anchor.set(0.5);
  const bl = bodyLen * scale;
  shadow.width = bl * 1.1;
  shadow.height = bl * 0.85;
  shadow.alpha = cfg.fish.shadowAlpha;
  shadow.y = bl * 0.12;

  container.addChild(shadow);
  container.addChild(tail);
  container.addChild(body);
  container.alpha = cfg.fish.alpha;
  // slight cool grade so the fish reads as sitting in the emerald water
  container.tint = cfg.fish.tint;
  container.visible = false;
  return { container, body, tail };
}

export function updateFish(fish, state, cfg) {
  fish.container.visible = state.phase === 'swim';
  if (!fish.container.visible) return;
  fish.container.x = state.x;
  fish.container.y = state.y;
  fish.container.rotation = state.heading + Math.PI / 2;
  // tail action scales with how hard the fish is swimming
  const effort = 0.55 + 0.65 * (state.speed / cfg.fish.speedMax);
  fish.tail.rotation = Math.sin(state.wagPhase) * cfg.fish.wagAmp * effort;
  fish.body.rotation = Math.sin(state.wagPhase) * 0.09 * effort;
}
