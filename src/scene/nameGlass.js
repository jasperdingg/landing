import { Container, Sprite, Texture, TilingSprite, DisplacementFilter } from 'pixi.js';
import { createCloudNoiseTexture } from './noise.js';

// The name as 3D glass type: bulbous rounded letters rendered with a real
// bevel pipeline — translucent tinted interior, bright top-inner bevel,
// dark bottom-inner shading, round specular hotspots, a fine bright edge
// and a pooled shadow. A backdrop-blur filter frosts the pond through the
// translucent letter bodies, and the sprite lives inside the displaced
// world so ripples bend the glass.

function textMask(text, font, W, H, tx, ty) {
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d');
  ctx.font = font;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(text, tx, ty);
  return c;
}

// band = mask minus (mask shifted by dx,dy): a contour-hugging edge strip
function band(mask, dx, dy) {
  const c = document.createElement('canvas');
  c.width = mask.width;
  c.height = mask.height;
  const ctx = c.getContext('2d');
  ctx.drawImage(mask, 0, 0);
  ctx.globalCompositeOperation = 'destination-out';
  ctx.drawImage(mask, dx, dy);
  return c;
}

export function createGlassName(text, displayFontPx) {
  // render at 2x and scale the sprite down: crisp bevels, smooth curves
  const fontPx = displayFontPx * 2;
  const font = `italic 700 ${fontPx}px 'Cormorant Garamond', Georgia, serif`;
  const measure = document.createElement('canvas').getContext('2d');
  measure.font = font;
  const textW = Math.ceil(measure.measureText(text).width);
  const pad = Math.ceil(fontPx * 0.5);
  const W = textW + pad * 2;
  // script fonts swing high and low — generous vertical room for Pacifico
  const H = Math.ceil(fontPx * 2.0) + pad;
  const tx = pad;
  const ty = H / 2;
  const t = Math.max(3, fontPx * 0.042); // slim bevels for the thin script strokes

  const mask = textMask(text, font, W, H, tx, ty);

  // glyph layer: everything here is clipped back to the letterforms at the end
  const glyphs = document.createElement('canvas');
  glyphs.width = W;
  glyphs.height = H;
  const g = glyphs.getContext('2d');

  // 1) translucent glass interior — cool aqua, denser toward the bottom
  g.drawImage(mask, 0, 0);
  g.globalCompositeOperation = 'source-in';
  // iridescent watery tint: the hue drifts subtly along the word, like light
  // splitting through thin glass — kept translucent so the pond shows through
  const body = g.createLinearGradient(0, 0, W, 0);
  body.addColorStop(0, 'rgba(205, 244, 236, 0.16)');
  body.addColorStop(0.3, 'rgba(186, 226, 246, 0.15)');
  body.addColorStop(0.55, 'rgba(214, 240, 224, 0.14)');
  body.addColorStop(0.8, 'rgba(192, 216, 250, 0.16)');
  body.addColorStop(1, 'rgba(206, 246, 240, 0.17)');
  g.fillStyle = body;
  g.fillRect(0, 0, W, H);
  g.globalCompositeOperation = 'source-over';

  // 2) dark bottom-inner shading (glass thickness gathering light)
  g.filter = `blur(${t * 0.7}px)`;
  g.globalAlpha = 0.42;
  g.drawImage(tint(band(mask, 0, -t), '#06291f'), 0, 0);
  // 3) broad soft top light entering the glass
  g.globalAlpha = 0.2;
  g.filter = `blur(${t * 1.6}px)`;
  g.drawImage(tint(band(mask, 0, t * 2.4), '#ffffff'), 0, 0);
  // 4) crisp top-inner bevel highlight
  g.globalAlpha = 0.7;
  g.filter = `blur(${Math.max(1, t * 0.35)}px)`;
  g.drawImage(tint(band(mask, 0, t), '#ffffff'), 0, 0);
  // 5) side accent (light also grazes the left of each stroke)
  g.globalAlpha = 0.18;
  g.filter = `blur(${t * 0.6}px)`;
  g.drawImage(tint(band(mask, t * 0.9, 0), '#ffffff'), 0, 0);
  g.filter = 'none';
  g.globalAlpha = 1;

  // clip everything back to the letterforms
  g.globalCompositeOperation = 'destination-in';
  g.drawImage(mask, 0, 0);
  g.globalCompositeOperation = 'source-over';

  // glyph glass canvas (no shadow — that gets its own layer under the underlay)
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d');
  ctx.drawImage(glyphs, 0, 0);
  ctx.font = font;
  ctx.textBaseline = 'middle';
  // jewelry edge: a soft halo line under a crisp hairline
  ctx.strokeStyle = 'rgba(220, 250, 244, 0.16)';
  ctx.lineWidth = Math.max(3.5, fontPx * 0.03);
  ctx.strokeText(text, tx, ty);
  ctx.strokeStyle = 'rgba(245, 255, 252, 0.65)';
  ctx.lineWidth = Math.max(1.4, fontPx * 0.011);
  ctx.strokeText(text, tx, ty);

  const sprite = new Sprite(Texture.from(c));
  sprite.scale.set(0.5); // 2x supersample → display size

  // pooled shadow, separate so the refracted underlay can sit above it
  const shadowCanvas = document.createElement('canvas');
  shadowCanvas.width = W;
  shadowCanvas.height = H + Math.ceil(fontPx * 0.16);
  {
    const sctx = shadowCanvas.getContext('2d');
    sctx.filter = `blur(${fontPx * 0.09}px)`;
    sctx.globalAlpha = 0.55;
    sctx.drawImage(tint(mask, '#01140d'), 0, fontPx * 0.1);
  }
  const shadow = new Sprite(Texture.from(shadowCanvas));
  shadow.scale.set(0.5);

  // letterform normal map: alpha gradient of the (blurred) mask drives the
  // lensing — flat centres stay clear, edges bend what's behind the glass
  const blurMaskC = document.createElement('canvas');
  blurMaskC.width = W;
  blurMaskC.height = H;
  {
    const bm = blurMaskC.getContext('2d');
    bm.filter = `blur(${t * 0.7}px)`;
    bm.drawImage(mask, 0, 0);
  }
  const src = blurMaskC.getContext('2d').getImageData(0, 0, W, H).data;
  const normalC = document.createElement('canvas');
  normalC.width = W;
  normalC.height = H;
  const nctx = normalC.getContext('2d');
  const out = nctx.createImageData(W, H);
  const alphaAt = (x, y) => src[(Math.max(0, Math.min(H - 1, y)) * W + Math.max(0, Math.min(W - 1, x))) * 4 + 3];
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const gx = (alphaAt(x + 2, y) - alphaAt(x - 2, y)) / 255;
      const gy = (alphaAt(x, y + 2) - alphaAt(x, y - 2)) / 255;
      const i = (y * W + x) * 4;
      out.data[i] = 128 + Math.max(-127, Math.min(127, gx * 160));
      out.data[i + 1] = 128 + Math.max(-127, Math.min(127, gy * 160));
      out.data[i + 2] = 128;
      out.data[i + 3] = 255;
    }
  }
  nctx.putImageData(out, 0, 0);
  const normalSprite = new Sprite(Texture.from(normalC));
  normalSprite.scale.set(0.5);
  normalSprite.renderable = false;

  const maskTexture = Texture.from(mask);
  const makeMask = (container) => {
    const m = new Sprite(maskTexture);
    m.scale.set(0.5);
    container.addChild(m);
    return m;
  };
  const container = new Container();
  container.addChild(shadow);

  // live refraction: main captures the scene behind the name into this
  // sprite's texture every frame; the letterform normal map bends it so the
  // pond visibly lenses through the glass (the Liquid Glass signature)
  const underlay = new Sprite(Texture.EMPTY);
  underlay.mask = makeMask(container);
  container.addChild(normalSprite);
  underlay.filters = [new DisplacementFilter({ sprite: normalSprite, scale: fontPx * 0.09 })];
  container.addChild(underlay);

  container.addChild(sprite);

  // 1) environment reflections: soft cloudy light sliding across the glass
  // (an env-map, the way real glass mirrors its surroundings)
  const env = new TilingSprite({
    texture: createCloudNoiseTexture(256),
    width: W,
    height: H,
  });
  env.scale.set(0.5);
  env.tileScale.set(2.4);
  env.blendMode = 'add';
  env.alpha = 0.08;
  env.mask = makeMask(container);
  container.addChild(env);

  // 2) hotspots that track the light source (cursor / caustics)
  const glintCanvas = document.createElement('canvas');
  glintCanvas.width = W;
  glintCanvas.height = H;
  const gl = glintCanvas.getContext('2d');
  const hotspots = 6;
  for (let i = 0; i < hotspots; i++) {
    const hx = tx + ((i + 0.5) / hotspots) * textW + ((i % 2) - 0.5) * fontPx * 0.14;
    const hy = ty - fontPx * (0.22 + (i % 3) * 0.06);
    const hr = fontPx * (0.1 + (i % 2) * 0.05);
    const hs = gl.createRadialGradient(hx, hy, 0, hx, hy, hr);
    hs.addColorStop(0, 'rgba(255,255,255,0.72)');
    hs.addColorStop(0.55, 'rgba(255,255,255,0.24)');
    hs.addColorStop(1, 'rgba(255,255,255,0)');
    gl.fillStyle = hs;
    gl.beginPath();
    gl.ellipse(hx, hy, hr * 1.5, hr, -0.35, 0, Math.PI * 2);
    gl.fill();
  }
  // tiny star sparkles along the strokes — they twinkle with the water light
  // since they live on the caustic-driven glint layer
  const sparkles = 7;
  for (let i = 0; i < sparkles; i++) {
    const sx = tx + ((i + 0.4) / sparkles) * textW + ((i * 37) % 23) - 11;
    const sy = ty + ((i * 53) % 2 ? -1 : 1) * fontPx * (0.18 + ((i * 29) % 17) / 60);
    const sr = fontPx * (0.045 + ((i * 41) % 13) / 400);
    gl.strokeStyle = 'rgba(255,255,255,0.85)';
    gl.lineWidth = Math.max(1.5, fontPx * 0.012);
    gl.lineCap = 'round';
    gl.beginPath();
    gl.moveTo(sx - sr, sy);
    gl.lineTo(sx + sr, sy);
    gl.moveTo(sx, sy - sr);
    gl.lineTo(sx, sy + sr);
    gl.moveTo(sx - sr * 0.4, sy - sr * 0.4);
    gl.lineTo(sx + sr * 0.4, sy + sr * 0.4);
    gl.moveTo(sx + sr * 0.4, sy - sr * 0.4);
    gl.lineTo(sx - sr * 0.4, sy + sr * 0.4);
    gl.stroke();
    const core = gl.createRadialGradient(sx, sy, 0, sx, sy, sr * 0.5);
    core.addColorStop(0, 'rgba(255,255,255,0.95)');
    core.addColorStop(1, 'rgba(255,255,255,0)');
    gl.fillStyle = core;
    gl.beginPath();
    gl.arc(sx, sy, sr * 0.5, 0, Math.PI * 2);
    gl.fill();
  }

  const glint = new Sprite(Texture.from(glintCanvas));
  glint.scale.set(0.5);
  glint.mask = makeMask(container);
  container.addChild(glint);

  // 3) the bevel edges, on their own layer so they can TWINKLE as water
  // light crosses them (edges catch light first on real glass)
  const edgeCanvas = document.createElement('canvas');
  edgeCanvas.width = W;
  edgeCanvas.height = H;
  {
    const ec = edgeCanvas.getContext('2d');
    ec.filter = `blur(${Math.max(1, t * 0.3)}px)`;
    ec.drawImage(tint(band(mask, 0, t * 1.15), '#ffffff'), 0, 0);
    ec.globalAlpha = 0.6;
    ec.drawImage(tint(band(mask, t * 0.8, 0), '#ffffff'), 0, 0);
  }
  const edge = new Sprite(Texture.from(edgeCanvas));
  edge.scale.set(0.5);
  edge.alpha = 0.5;
  edge.mask = makeMask(container);
  container.addChild(edge);

  // 4) a bright slanted streak that periodically sweeps the whole word
  const sweepCanvas = document.createElement('canvas');
  sweepCanvas.width = Math.ceil(W * 0.2);
  sweepCanvas.height = H;
  {
    const sc = sweepCanvas.getContext('2d');
    const sg = sc.createLinearGradient(0, 0, sweepCanvas.width, 0);
    sg.addColorStop(0, 'rgba(255,255,255,0)');
    sg.addColorStop(0.45, 'rgba(255,255,255,0.5)');
    sg.addColorStop(0.5, 'rgba(255,255,255,0.75)');
    sg.addColorStop(0.55, 'rgba(255,255,255,0.5)');
    sg.addColorStop(1, 'rgba(255,255,255,0)');
    sc.fillStyle = sg;
    sc.setTransform(1, 0, -0.42, 1, sweepCanvas.width * 0.21, 0);
    sc.fillRect(-sweepCanvas.width, 0, sweepCanvas.width * 3, H);
  }
  const sweep = new Sprite(Texture.from(sweepCanvas));
  sweep.scale.set(0.5);
  sweep.alpha = 0;
  sweep.mask = makeMask(container);
  container.addChild(sweep);

  return { container, glint, env, edge, sweep, underlay, width: W / 2, height: H / 2 };
}

// paint a mask-shaped canvas in a solid colour
function tint(maskCanvas, color) {
  const c = document.createElement('canvas');
  c.width = maskCanvas.width;
  c.height = maskCanvas.height;
  const ctx = c.getContext('2d');
  ctx.drawImage(maskCanvas, 0, 0);
  ctx.globalCompositeOperation = 'source-in';
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, c.width, c.height);
  return c;
}
