# "One Living Surface" — Pond Realism Upgrade

**Date:** 2026-07-23
**Status:** Approved by Jasper (design conversation, 2026-07-23)
**Baseline for revert:** git tag `pre-realism-baseline` (commit `d554b71`)

## Goal

Elevate the landing page from "sprites composited over a water background" to
"one simulated water surface that every object rides." Keep the current visual
identity (lush stylized koi pond) while making it dramatically more realistic
and dynamic. The page's job is **aesthetic showpiece** — visual craft is the
product; informational content stays minimal (name, location, three link pads).

## Core principle

A single water height field drives everything. When a ripple travels, pads
flex over it in sequence, droplets wobble, the surface glints — all from the
same wavefront. Coherent motion, not per-object sine waves, is what reads as
"real."

## Non-goals

- No art-direction pivot (no painterly/photoreal re-render of all assets)
- No content additions (bio, projects, resume)
- No change to deploy story (GitHub Pages, `dist/`, base `/landing/`)
- No sound (may be a later round)

## Architecture

### 0. `WaterField` — new module `src/scene/waterField.js` (foundation)

CPU-side analytic water surface shared by all object systems. API:

- `heightAt(x, y)` → surface height (px, signed)
- `slopeAt(x, y)` → gradient vector (for tilt/roll and droplet sliding)
- `update(dt)` — advances time, gust fronts, fish bulges

Composed of four additive wave sources:

1. **Ambient** — 2–3 drifting sine/noise octaves (resting breath of the pond)
2. **Ripple rings** — evaluates the SAME ring list `src/input/ripples.js`
   already maintains (life, speed, thickness, strength), analytically:
   a damped ring wave at radius `speed * age`, gaussian cross-section
3. **Fish bulges** — moving gaussian mound under each surface koi
   (position/velocity supplied by the fish system each frame); deep karasu
   excluded
4. **Gust fronts** — traveling wave packets (line front, gaussian envelope)
   spawned by the gust scheduler (§6)

Perf contract: sampled per pad-vertex per frame (~60 pads × 25 verts). Ripple
evaluation is spatially culled — a ring contributes only where the sample
point lies within the ring's radius band. The GPU water shader is unchanged
in its role (pixel-level water); WaterField is the object-level mirror.

Slope is computed analytically where cheap, else central differences of
`heightAt` (tested against numerical derivative either way).

### 1. Composition — windows in the canopy

- **~75% pad coverage** (down from near-100%), tuned by eye
- Pads spawn in **colonies**: cluster spawner picks N anchor points, each
  colony gets mature pads + smaller young pads (wider scale variance than
  today), plus flower placement biased near colonies (lilies grow from the
  same rhizome)
- **Keep-out zone** around the name/subtitle rect: no pads/flowers spawn
  inside; fish steering treats it as a soft avoid region so they cross but
  don't linger
- **One koi corridor**: a band of open water (roughly lower-middle of the
  viewport, tuned by eye) where deep water, caustics, and fish stay visible
- Existing collision/repulsion/home-spring systems stay on top of this

### 2. Dynamic pads — the centerpiece

Each lily pad is upgraded from `Sprite` to **`MeshPlane`** (~5×5 vertices):

- Per-frame, vertices sample WaterField → pads **heave** (uniform lift),
  **tilt** (slope at center), and **bend** (per-vertex offsets; edges lag
  center like a flexible leaf)
- **Specular glint layer**: a highlight sprite per pad whose alpha follows
  tilt-vs-light-direction, so colonies shimmer as a wave crosses them
- **Droplets** (lotus effect): 0–4 small lens-like sprites per pad; they
  jiggle with pad motion, slide down the tilt gradient, merge when they
  touch, and roll off the rim with a tiny sparkle. Replenished by wash-over
  events (strong ripple hit or fish nudge)
- **Meniscus**: soft dark contact ring under each pad's rim (surface tension
  grounding)
- **Tethering**: each pad springs toward its colony anchor (replaces the
  current independent home-spring target; same spring math, new target
  semantics). Gust forces push pads to the tether limit; they swing back
- **Variance flags** per pad: slight rim curl, worn/brown edge tint, and one
  or two half-submerged pads (darker, water sheen, no droplets)
- Flowers keep their current sprite rendering but sample WaterField for
  bob/tilt so they ride the same waves (no mesh needed at their size)

### 3. Koi upgrades

- **Pectoral fins**: two fin sprites per koi, swaying out of phase with the
  tail wag (procedurally drawn or simple PNG; same palette as body)
- **Feed events**: every ~20–45 s one koi steers to a point in open water
  (corridor or any low-pad-density spot), rises — scale up slightly,
  blur/tint sharpen — nose breaks the surface, emits 3–4 concentric ripple
  rings into the shared ring list, then sinks back to cruise. No new mouth
  art; the rise + rings sell the gulp
- **Pads heave over passing fish** — free via fish bulges in WaterField
- **Depth tint**: koi shift subtly darker/green-desaturated when deeper
  (feed rise brightens them — reinforces the vertical motion)

### 4. Light realism

- **Caustic occlusion**: pad (+flower) silhouettes drawn each frame into a
  downscaled, blurred RenderTexture; the pond shader samples it to darken
  caustics and shallow-light under colonies — pools of shadow beneath pads
- **Sky glints**: faint specular sparkle on ripple crests in open water
  (shader-side, keyed off the existing displacement/ripple data)

### 5. Entrance choreography (~2.5 s)

Timeline on load: near-black depth + heavy vignette → light rays bloom and
caustics ramp up → colonies drift/scale into place with slight stagger →
name glass ripples in → interactive. Honors reduced-motion (existing
`motion.forceReducedMotion` / media query): skip straight to final state.

### 6. Wind & ambience

- **Gust scheduler**: every 20–60 s, a wave-packet front sweeps across the
  pond (random direction ±30° of a prevailing wind); pads lean coherently as
  it passes; surface shimmer streak via the same front in shader ripple data
- **Slow light drift**: caustic intensity, ray angle, and color temperature
  drift on a minutes-long noise loop so long visits never see a static scene

### 7. Performance & degradation

- Target 60 fps on a mid laptop; measure with a frame-time probe during dev
- Spatial culling of ripple evaluation (above); mesh updates skipped for
  offscreen pads
- Graceful degradation knobs in `config.js`: mesh resolution, droplet count,
  gust frequency — reduced automatically on small screens / reduced motion
  (existing `minCount` pattern)

## Config

All new tunables live in `src/config.js` following the existing style:
`waterField.*`, `pads.mesh.*`, `pads.droplets.*`, `colonies.*`, `koi.feed.*`,
`gusts.*`, `entrance.*`, `lightDrift.*`, `occlusion.*`.

## Testing

- **Vitest** (existing setup): WaterField ring/ambient math — slope matches
  numerical derivative; ripple culling returns identical results to
  brute-force; droplet merge/roll-off state machine; colony spawner respects
  keep-out zones and coverage bounds; gust scheduler bounds
- **Playwright visual checks** at staged moments (post-entrance, mid-gust,
  feed event) — screenshot review during development, as done previously
- Manual perf pass on a throttled CPU profile before calling it done

## Build order

§0 WaterField → §2 dynamic pads → §1 composition → §3 koi → §4 light →
§5 entrance → §6 wind/drift — foundation first, visual check after each
stage against the dev server.

## Revert story

Baseline preserved as tag `pre-realism-baseline`. Work proceeds in commits
per stage so any stage can be reverted independently.
