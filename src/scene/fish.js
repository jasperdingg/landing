import { Assets, Container, Graphics, Sprite } from 'pixi.js';
import { createShadowTexture } from './shadows.js';

const VARIANTS = ['goldfish', 'shubunkin', 'benigoi', 'karasu', 'midnight', 'umbra'];

let finTexCache = null;
function getFinTexture(renderer) {
  if (finTexCache) return finTexCache;
  const g = new Graphics();
  // translucent teardrop: narrow at the shoulder, rounded at the tip
  g.moveTo(0, 0)
    .bezierCurveTo(26, 6, 34, 30, 18, 46)
    .bezierCurveTo(8, 38, 0, 18, 0, 0)
    .fill({ color: 0xffffff, alpha: 0.62 });
  finTexCache = renderer.generateTexture({ target: g, antialias: true });
  g.destroy();
  return finTexCache;
}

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

export function createFish(textures, cfg, sizeScale = 1, renderer) {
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

  const finTex = getFinTexture(renderer);
  const finL = new Sprite(finTex);
  const finR = new Sprite(finTex);
  finR.scale.x = -1; // mirror
  for (const fin of [finL, finR]) {
    fin.anchor.set(0.1, 0.08);
    fin.alpha = cfg.fish.finAlpha;
  }
  const shoulderY = -bodyLen * scale * 0.16;
  const shoulderX = bodyLen * scale * 0.19;
  finL.x = -shoulderX; finL.y = shoulderY;
  finR.x = shoulderX; finR.y = shoulderY;
  finL.scale.set(scale * cfg.fish.finScale, scale * cfg.fish.finScale);
  finR.scale.set(-scale * cfg.fish.finScale, scale * cfg.fish.finScale);
  container.addChildAt(finL, container.getChildIndex(tail));
  container.addChildAt(finR, container.getChildIndex(tail));

  container.alpha = cfg.fish.alpha;
  // slight cool grade so the fish reads as sitting in the emerald water
  container.tint = cfg.fish.tint;
  container.visible = false;
  return { container, body, tail, finL, finR };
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
  // pectoral fins stroke out of phase with the tail, wider when cruising slow
  const finBeat = Math.sin(state.wagPhase * 0.9 + Math.PI / 2);
  const spread = cfg.fish.finBase + (1 - state.speed / cfg.fish.speedMax) * cfg.fish.finSpread;
  fish.finL.rotation = spread + finBeat * cfg.fish.finAmp;
  fish.finR.rotation = -spread - finBeat * cfg.fish.finAmp;
}
