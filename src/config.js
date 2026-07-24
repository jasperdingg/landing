export const config = {
  water: {
    // Solid light blue backdrop (flat — no gradient/glow).
    topColor: '#7cc6f2',
    midColor: '#7cc6f2',
    deepColor: '#7cc6f2',
    sun: { x: 0.5, y: 0.32, radius: 0.62, color: '#ffffff', intensity: 0 },
  },
  caustics: { alpha: 0.05, scale: 1.6, speedX: 0.02, speedY: 0.015, blend: 'add' },
  flowers: {
    baseCount: 54,
    minCount: 20,
    referenceArea: 1280 * 720,
    depthLayers: 3,
    // All flowers on the surface: uniform size, no blur, no depth tint.
    scaleByDepth: [1, 1, 1],
    alphaByDepth: [1, 1, 1],
    blurByDepth: [0, 0, 0],
    // whisper of cool ambient grade so the flora sits in the emerald light
    tintByDepth: ['#eef6f0', '#eef6f0', '#eef6f0'],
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
  // Pads grow in colonies from shared rhizomes: clustered anchors, mature
  // pads with young ones beside them, blooms as satellites. The koi
  // corridor is a band of open water kept mostly pad-free.
  colonies: {
    padsPerColony: 7,
    spread: 150,          // gaussian offset of members around the anchor (px)
    floraShare: 0.28,     // fraction of ambient specs that are blooms/ferns
    matureScale: [0.9, 1.18],
    youngScale: [0.45, 0.7],
    youngShare: 0.35,     // fraction of pads that are young
    corridorY: 0.56,      // koi corridor top (fraction of height)
    corridorH: 0.2,       // corridor height (fraction of height)
    corridorKeep: 0.85,   // probability an anchor inside the corridor is rejected
  },
  // Dynamic pads: mesh resolution, bend strength, and the tilt/skew read.
  pads: {
    mesh: { verticesX: 5, verticesY: 5 },
    bendPx: 220,        // vertex displacement per unit slope difference
    skewFactor: 1.1,    // center-slope -> mesh skew (fake 3D tilt)
    maxSkew: 0.14,
    meniscusAlpha: 0.4,
    glintGain: 14,      // slope-facing-light -> glint alpha
    glintMax: 0.5,
  },
  // Lotus-effect droplets: water beads that jiggle on the pads, slide
  // downhill when a pad tilts, merge, and roll off the rim.
  droplets: {
    maxPerPad: 3,
    rMin: 2.2,
    rMax: 4.5,
    maxR: 7,
    slideAccel: 2600, // slope -> acceleration (px/s^2 per unit slope)
    friction: 3.2,    // per-second velocity damping
    edgeFactor: 0.92, // roll-off boundary as a fraction of pad radius
    washChance: 0.5,  // chance a wash-over event spawns a bead
  },
  ripples: {
    ambientScale: 14,
    ambientSpeed: { x: 8, y: 5 },
    cursorScale: 42,
    ring: { life: 1.4, speed: 260, thickness: 40, strength: 0.9 },
    spawnIntervalMs: 45,
    maxRipples: 60,
  },
  // One shared water surface: every floating object samples this field.
  // Ambient octaves are gentle directional swells; ripples/bulges/gusts
  // are injected by the systems that own them.
  waterField: {
    ambient: [
      { amp: 1.7, wavelength: 460, dirX: 1, dirY: 0.35, speed: 26 },
      { amp: 1.0, wavelength: 240, dirX: -0.6, dirY: 1, speed: 20 },
      { amp: 0.6, wavelength: 130, dirX: 0.2, dirY: -1, speed: 34 },
    ],
    rippleAmpPx: 5,     // crest height of a fresh cursor/fish ripple
    slopeEpsilon: 4,    // central-difference step for slopeAt (px)
    fishBulge: { ampPx: 6, radius: 130 },
  },
  // Occasional wind gusts: a wave-packet front sweeps the pond and the
  // pads lean together as it passes.
  gusts: {
    intervalMin: 20,
    intervalMax: 60,
    speed: 320,      // front travel px/s
    width: 240,      // gaussian half-width of the front band (px)
    ampPx: 5,        // surface lift at the front
    life: 7,         // seconds before the gust expires
    leanForce: 210,  // horizontal push on pads at the front (px/s^2)
  },
  // Crest sparkle: bright dashes riding ripple rings on the light side.
  glints: { alpha: 0.5, gain: 0.55, color: 'rgb(225,255,240)' },
  // Load choreography: depth -> rays bloom -> colonies drift in -> name.
  entrance: {
    duration: 2.6,
    coverEnd: 0.45,   // fraction of duration when the black cover is gone
    raysSpan: [0.1, 0.55],
    padsSpan: [0.25, 0.85],
    nameSpan: [0.62, 1.0],
  },
  // The light breathes on a minutes-long cycle so a long visit never sees
  // a static scene.
  lightDrift: { depth: 0.3, periodSec: 140 },
  // Smooth soft flee field (quadratic falloff) for the gentle lean at range,
  // plus a soft "core" that gradually ejects any flower the cursor sits on
  // (coreRate = how fast it eases out, per second) so it can't be passed over.
  repulsion: { radius: 150, strength: 1600, coreRadius: 58, coreRate: 13, springBack: 2.5 },
  vignette: { alpha: 0.32, innerRadius: 0.52, outerRadius: 1.08 },
  // The static sky beams (overlay, outside the water warp — they never move).
  // Alpha raised from 0.14 when the wobbling in-water rays were retired.
  shafts: { alpha: 0.2, angle: -0.32 },
  links: { sizePx: 205, radius: 80, cursorResist: 0.12 },
  motion: { forceReducedMotion: false },
  pond: {
    bgColor: '#04160f',
    deepColor: '#04160f',
    shallowColor: '#0d3a2c',
    causticColor: '#7fe0c3',
    causticIntensity: 0.38,
    causticScale: 3.4,
    causticSpeed: 0.35,
    rayColor: '#bfffe9',
    // In-water rays live inside the displaced water layer, so they wobble
    // with every ripple no matter what. 0 = off; the static sky beams are
    // the overlay light shafts, which never move.
    rayIntensity: 0,
    grain: 0.02,
    occlusionStrength: 0.75,
  },
  reflection: { alpha: 0.34, tint: '#9fd8c6', scaleY: 0.55, offsetFactor: 1.5, blur: 2.5 },
  shadow: { alpha: 0.5, scaleFactor: 0.9, offsetY: 12 },
  particles: {
    baseCount: 40,
    minCount: 12,
    sizeMin: 1.5,
    sizeMax: 4,
    speedMin: 2,
    speedMax: 8,
    alphaMin: 0.05,
    alphaMax: 0.22,
    swayAmp: 6,
    swayFreqMin: 0.05,
    swayFreqMax: 0.2,
    color: '#bfe8d8',
  },
  fish: {
    sizePx: 320,
    speedMin: 110,
    speedMax: 175,
    accel: 170,
    burstChance: 0.4,
    burstFactor: 1.4,
    burstIntervalMin: 1.6,
    burstIntervalMax: 4,
    separationRadius: 260,
    separationStrength: 320,
    wanderAmp: 0.25,
    wanderFreq: 0.5,
    turnBiasMax: 0.12,
    cruiseMin: 7,
    cruiseMax: 14,
    cooldownMin: 2,
    cooldownMax: 5,
    exitTurnRate: 1.2,
    wallDist: 150,
    wallTurnRate: 2.9,
    wagBase: 4,
    wagPerSpeed: 0.05,
    wagAmp: 0.38,
    margin: 150,
    repulseRadius: 330,
    repulseStrength: 9800,
    rippleIntervalMs: 260,
    alpha: 0.95,
    tint: '#e9f3ec',
    shadowAlpha: 0.34,
    finAlpha: 0.55,
    finScale: 0.5,
    finAmp: 0.3,
    finBase: 0.5,
    finSpread: 0.5,
  },
  // The deep karasu: overrides merged over `fish`. It cruises far below the
  // canopy — slower, darker, blurred — and never touches the surface: no
  // ripples, no flora repulsion, no shadow.
  deepFish: {
    sizePx: 400,
    speedMin: 45,
    speedMax: 75,
    accel: 60,
    burstChance: 0.12,
    burstFactor: 1.25,
    cruiseMin: 12,
    cruiseMax: 22,
    cooldownMin: 6,
    cooldownMax: 14,
    wagBase: 2.2,
    wagPerSpeed: 0.03,
    margin: 220,
    alpha: 0.9,
    tint: '#dcece4',
    shadowAlpha: 0,
    blur: 3.5,
  },
  // Surface feeding: every so often a koi drifts to open water, rises,
  // gulps at the surface (rings of ripples), and sinks back down.
  feed: {
    intervalMin: 20,
    intervalMax: 45,
    approachSpeed: 60,
    arriveDist: 46,
    riseSec: 1.1,
    gulpSec: 1.2,
    sinkSec: 1.4,
    rings: 4,
    ringGapSec: 0.28,
    bulgeBoost: 2.2,   // fish bulge amp multiplier while gulping
    scaleBoost: 0.1,   // sprite scale-up at full rise
    approachTimeout: 9,
  },
};

export default config;
