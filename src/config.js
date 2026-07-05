export const config = {
  water: {
    topColor: '#bfe6ff',
    midColor: '#4aa8e0',
    deepColor: '#1f6fb2',
    sun: { x: 0.5, y: 0.24, radius: 0.5, color: '#ffffff', intensity: 0.72 },
  },
  caustics: { alpha: 0.18, scale: 1.6, speedX: 0.02, speedY: 0.015, blend: 'add' },
  flowers: {
    baseCount: 42,
    minCount: 16,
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
    bounce: 5,
    drift: { speedMin: 3, speedMax: 9 },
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
  repulsion: { radius: 260, strength: 3200, clearRadius: 95, springBack: 2.5 },
  vignette: { alpha: 0.55, innerRadius: 0.42, outerRadius: 0.95 },
  motion: { forceReducedMotion: false },
};

export default config;
