import { Container, Graphics, Sprite, Text, Texture } from 'pixi.js';
import { BackdropBlurFilter } from 'pixi-filters';

// Apple-style liquid glass: a floating pill of real frosted glass.
// The pond genuinely refracts through it (backdrop blur), the rim catches
// light top-left and shades bottom-right (edge lensing), a specular streak
// sweeps slowly across, and the whole plate lives inside the displaced
// world so ripples bend it. Returns { container, streak, width, height }.
export function createGlassName(text, fontPx) {
  const label = new Text({
    text,
    style: {
      fontFamily: "'Cormorant Garamond', Georgia, serif",
      fontStyle: 'italic',
      fontWeight: '700',
      fontSize: fontPx,
      fill: 0xfbfffd,
      dropShadow: { alpha: 0.55, blur: 4, color: 0x03231a, distance: 2, angle: Math.PI / 2 },
    },
  });

  const padX = fontPx * 0.52;
  const padY = fontPx * 0.16;
  const W = Math.ceil(label.width + padX * 2);
  const H = Math.ceil(label.height + padY * 2);
  const R = H / 2; // full pill

  const container = new Container();

  // soft drop shadow pooling beneath the plate
  const shadowCanvas = document.createElement('canvas');
  shadowCanvas.width = W + 80;
  shadowCanvas.height = H + 80;
  {
    const sctx = shadowCanvas.getContext('2d');
    sctx.filter = 'blur(16px)';
    sctx.fillStyle = 'rgba(1, 20, 13, 0.55)';
    sctx.beginPath();
    sctx.roundRect(40, 46, W, H, R);
    sctx.fill();
  }
  const shadow = new Sprite(Texture.from(shadowCanvas));
  shadow.x = -40;
  shadow.y = -40;
  container.addChild(shadow);

  // the glass itself: the pond refracts through this frosted layer
  const frost = new Graphics().roundRect(0, 0, W, H, R).fill({ color: 0xffffff, alpha: 0.1 });
  frost.filters = [new BackdropBlurFilter({ strength: 12, quality: 4 })];
  container.addChild(frost);

  // cool interior tint + gentle top-light gradient (canvas for smoothness)
  const innerCanvas = document.createElement('canvas');
  innerCanvas.width = W;
  innerCanvas.height = H;
  {
    const ictx = innerCanvas.getContext('2d');
    ictx.beginPath();
    ictx.roundRect(0, 0, W, H, R);
    ictx.clip();
    const g = ictx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, 'rgba(255,255,255,0.22)');
    g.addColorStop(0.35, 'rgba(220,244,236,0.07)');
    g.addColorStop(1, 'rgba(160,215,200,0.05)');
    ictx.fillStyle = g;
    ictx.fillRect(0, 0, W, H);
  }
  container.addChild(new Sprite(Texture.from(innerCanvas)));

  // edge lensing: bright rim from the top-left light, dark seat at bottom-right
  const rimCanvas = document.createElement('canvas');
  rimCanvas.width = W;
  rimCanvas.height = H;
  {
    const rctx = rimCanvas.getContext('2d');
    const bright = rctx.createLinearGradient(0, 0, W * 0.7, H * 1.4);
    bright.addColorStop(0, 'rgba(255,255,255,0.9)');
    bright.addColorStop(0.45, 'rgba(255,255,255,0.18)');
    bright.addColorStop(1, 'rgba(255,255,255,0)');
    rctx.strokeStyle = bright;
    rctx.lineWidth = 2.2;
    rctx.beginPath();
    rctx.roundRect(1.2, 1.2, W - 2.4, H - 2.4, R - 1.2);
    rctx.stroke();
    const dark = rctx.createLinearGradient(W, H, W * 0.3, H * -0.4);
    dark.addColorStop(0, 'rgba(2, 30, 20, 0.45)');
    dark.addColorStop(0.5, 'rgba(2, 30, 20, 0)');
    rctx.strokeStyle = dark;
    rctx.lineWidth = 1.6;
    rctx.beginPath();
    rctx.roundRect(1.5, 1.5, W - 3, H - 3, R - 1.5);
    rctx.stroke();
  }
  container.addChild(new Sprite(Texture.from(rimCanvas)));

  // specular streak that sweeps slowly across the glass
  const streakCanvas = document.createElement('canvas');
  const SW = Math.ceil(W * 0.36);
  streakCanvas.width = SW;
  streakCanvas.height = H;
  {
    const stx = streakCanvas.getContext('2d');
    const g = stx.createLinearGradient(0, 0, SW, 0);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(0.42, 'rgba(255,255,255,0.34)');
    g.addColorStop(0.5, 'rgba(255,255,255,0.5)');
    g.addColorStop(0.58, 'rgba(255,255,255,0.34)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    stx.fillStyle = g;
    stx.setTransform(1, 0, -0.35, 1, SW * 0.18, 0); // slanted band
    stx.fillRect(-SW, 0, SW * 3, H);
  }
  const streak = new Sprite(Texture.from(streakCanvas));
  streak.alpha = 0.55;
  const streakMask = new Graphics().roundRect(0, 0, W, H, R).fill(0xffffff);
  streak.mask = streakMask;
  container.addChild(streakMask);
  container.addChild(streak);

  // the name, crisp on the glass
  label.x = padX;
  label.y = padY;
  container.addChild(label);

  return { container, streak, width: W, height: H };
}
