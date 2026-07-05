# Deep Pond Backdrop — Design Spec

**Date:** 2026-07-05
**Project:** `jasperdingg/landing` (personal landing page for Jasper Ding)
**Scope:** Replace the current flat light-blue backdrop with a realistic
**twilight dark-emerald deep pond**; the existing flowers float on its surface.
Name/typography remains out of scope (later phase).

## Goal

The scene reads as **flowers floating on a deep, dark, alive pond**: near-black
emerald water with visible depth, animated caustics and soft god-rays, each
flower casting a rippled reflection and a soft contact shadow, faint particles
drifting in the depths. All existing interactivity is preserved — flowers
drift, bob, spring back home, never overlap, part smoothly around the cursor —
and the cursor's ripples visibly disturb the water and the reflections.

Success criteria:

- Reads as a deep pond at twilight, not a flat color or a "game" look.
- Flowers read as *floating on* the surface (reflections + contact shadows are
  the key cues), not pasted over a background.
- ~60fps on desktop; degrades gracefully on mobile (particle/flower counts
  scale down); `prefers-reduced-motion` yields a calm static scene.
- All existing tests keep passing; new pure logic (particles, reflection
  transform math) is unit-tested. Visuals verified in-browser.

## Mood (decided)

**Twilight / dark emerald:** very dark, near-black emerald depths
(≈ `#04160f` deep center → `#0d3a2c` shallower edges), strong-but-soft light
rays, dramatic and cinematic. Flowers glow against the dark water. Exact hexes
are tunables in `config.js`, to be dialed in visually.

## Realism features (all decided in)

1. **Depth gradient + darkening** — water darkens toward the deep center;
   subtle radial + vertical falloff so it feels volumetric, not flat.
2. **Flower reflections** — each flower mirrored beneath itself: faded,
   emerald-tinted, softly blurred, vertically compressed, and rippled by the
   displacement filters. The single biggest "floating" cue.
3. **Caustics + god-rays** — animated underwater light shimmer plus soft
   volumetric rays filtering down; slow, organic, never busy.
4. **Contact shadows + floating particles** — a soft dark halo where each
   flower meets the water (waterline), and faint drifting motes/pollen in the
   depths for parallax life.

## Rendering approach (decided)

**Custom WebGL water shader** on a full-screen PixiJS v8 `Mesh`
(`Shader.from(vertex, fragment)`), animated by time uniforms: depth gradient,
caustics, and god-rays computed in GLSL in one cohesive pass. This gives real
light behavior and an "alive" surface that layered sprites can't match.

**Fallback (documented, only if the shader path proves unworkable):** layered
sprites — radial-gradient depth sprite + two counter-drifting tiling caustic
layers + additive ray sprites. The module boundary (`pondWater.js` exposing
`createPondWater(app, cfg)` + `stepPondWater(sys, dtSec)`) is identical either
way, so a swap does not touch `main.js`.

## Layer stack (back → front)

1. **Pond water shader** — full-screen Mesh: depth gradient, caustics, god-rays.
2. **Floating particles** — faint drifting motes (additive, low alpha).
3. **Flower reflections** — mirrored sprites below each flower.
4. **Contact shadows** — soft dark ellipse under each flower.
5. **Flowers** — existing sprites, behavior unchanged.
6. **Displacement filters** — existing ambient wobble + cursor ripples applied
   to the whole `world` container so water, reflections, shadows, and flowers
   ripple together.

The vignette layer (currently alpha 0) is retired/kept at 0 — the shader's own
depth darkening replaces it.

## Modules

- `src/scene/pondWater.js` *(new)* — `createPondWater(app, cfg)` →
  `{ mesh, step(dtSec) }`; owns the GLSL. No pure logic to unit test (visual).
- `src/scene/particles.js` *(new)* — `createParticleSpecs(count, bounds, rng, cfg)`
  and `stepParticle(spec, dtSec, bounds, cfg)` are **pure** (unit-tested);
  `renderParticles`/`updateParticles` are the Pixi side.
- `src/scene/reflections.js` *(new)* — `reflectionTransform(spec, cfg)` is
  **pure** (unit-tested): given a flower spec returns `{x, y, scaleY, alpha,
  rotation}` for its mirror. `createReflections`/`updateReflections` are Pixi.
- `src/scene/shadows.js` *(new)* — soft radial-gradient shadow texture +
  per-flower shadow sprites tracking position/scale (Pixi; trivial math).
- `src/scene/waterLayer.js`, `src/scene/caustics.js` — retired from `main.js`
  (superseded by the shader; files may remain for the fallback path).
- `src/main.js` — re-layered per the stack above; everything else (pointer,
  repulsion, collisions, spring-home, reduced-motion, resize-reload) unchanged.
- `src/config.js` — new `pond` group (depth colors, caustic scale/speed/
  intensity, ray angle/intensity), `reflection` group (alpha, tint, offset,
  scaleY, blur), `shadow` group (alpha, scale, offset), `particles` group
  (count, size, speed, alpha). Flower tunables unchanged.

## Interactions with existing systems

- **Reflections/shadows follow flowers** every frame in the same ticker pass
  that updates flower sprites (order: step specs → collisions → update flowers
  → update reflections/shadows).
- **Cursor ripples & ambient wobble**: unchanged; because reflections/shadows
  live inside `world`, they are displaced together with the water — free
  realism.
- **Reduced motion**: shader time stays frozen (static frame), particles
  static, everything renders once — same pattern as today.
- **Mobile**: particle count scales with viewport area like flowers do.
- **Background color** (`app.init` background + `index.html` body) updated to
  the deep emerald so load-in doesn't flash light blue.

## Non-goals

- No name/typography work (later phase).
- No true 3D / no changes to flower physics.
- No photo/video backdrop.
- No new user-facing controls; tuning stays in `config.js`.
