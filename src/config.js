export const config = {
  water: {
    // Bright, even sky-blue (looking up through clear water), like the reference.
    topColor: '#cdecff',
    midColor: '#69bdf0',
    deepColor: '#3f92da',
    sun: { x: 0.5, y: 0.32, radius: 0.62, color: '#ffffff', intensity: 0.3 },
  },
  caustics: { alpha: 0.18, scale: 1.6, speedX: 0.02, speedY: 0.015, blend: 'add' },
  flowers: {
    baseCount: 46,
    minCount: 18,
    referenceArea: 1280 * 720,
    depthLayers: 3,
    // All flowers on the surface: uniform size, no blur, no depth tint.
    scaleByDepth: [1, 1, 1],
    alphaByDepth: [1, 1, 1],
    blurByDepth: [0, 0, 0],
    tintByDepth: ['#ffffff', '#ffffff', '#ffffff'],
    // No-overlap collisions: flowers push apart and bounce off each other.
    collisionRadiusFactor: 0.4,
    collisionIterations: 3,
    bounce: 4,
    // Each flower springs back toward its home (initial) position.
    homeStiffness: 6,
    homeDamping: 4,
    bob: { ampMin: 1, ampMax: 3, freqMin: 0.15, freqMax: 0.4 },
    spin: { min: -0.06, max: 0.06 },
    sizePx: 175,
  },
  ripples: {
    ambientScale: 14,
    ambientSpeed: { x: 8, y: 5 },
    cursorScale: 42,
    ring: { life: 1.4, speed: 260, thickness: 40, strength: 0.9 },
    spawnIntervalMs: 45,
    maxRipples: 60,
  },
  // radius/strength = soft flee field; clearRadius = hard bubble the cursor
  // keeps empty (flowers physically can't enter it).
  repulsion: { radius: 210, strength: 2100, clearRadius: 72, springBack: 2.5 },
  vignette: { alpha: 0.22, innerRadius: 0.5, outerRadius: 1.0 },
  motion: { forceReducedMotion: false },
};

export default config;
