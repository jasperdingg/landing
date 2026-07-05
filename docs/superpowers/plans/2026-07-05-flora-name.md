# Flora Name Implementation Plan

**Goal:** "Jasper Ding" is written on the pond in living flowers — small bright
blossoms whose HOME positions trace the letterforms. The cursor (or a passing
koi) scatters them; every blossom springs back home and the name re-forms. A
faint bioluminescent glow of the name in the water beneath keeps it legible
even mid-scatter.

**Architecture:** At startup, render the name to an offscreen canvas at the
responsive target width, grid-sample the filled pixels into ~100–140 letter
points, and hand those to `createFlowerSpecs` as pinned homes for small
"letter blossoms" (waterlily/hyacinth textures, ~46px, tiny collision radius
so they can sit close). Ambient flora (pads/ferns) spawn OUTSIDE the name's
bounding box so they never bury it at rest. The same canvas, blurred and
tinted emerald, becomes a glow sprite in the water just above the pond shader.
All existing physics (spring-home, collisions, cursor + fish repulsion,
ripple displacement) apply unchanged — that's what makes it alive.

**Tasks (executed inline by the controller with visual iteration):**
1. `src/scene/nameText.js` — `sampleNamePoints(text, targetWidth, spacing)`
   (offscreen canvas → staggered-grid points + source canvas) and
   `createNameGlow(nameCanvas, cfg)` (blur + tint → additive Sprite).
2. `src/scene/flowerSpec.js` — `createFlowerSpecs` accepts an optional
   `layout = { points, textureIndices, sizePx, radius, avoid }`: letter specs
   pinned exactly at the points (excluded from init relaxation), ambient homes
   resampled to stay outside `avoid`. Per-spec `sizePx`/`radius` respected by
   `renderFlowerField`. Unit tests for pinning + avoidance.
3. `src/scene/flowers.js` — `loadFlowerTextures` also returns the manifest
   names so main can pick letter textures (waterlily*/hyacinth*) by name;
   `renderFlowerField` honors per-spec `sizePx`.
4. `src/main.js` — build the layout from screen size, add the glow sprite
   above the pond mesh, create letter + ambient specs together, everything
   else untouched. `config.name` group holds all tunables (text, yFrac 0.42,
   width fraction/max, spacing, letter size/radius, glow color/alpha/blur).
5. Visual iteration: legibility (density/size/glow), scatter/re-form feel,
   fish crossing the name, mobile spacing floor. Commit when it sings.

**Risks/mitigations:** Legibility is the whole game — mitigated by the glow
underlay (always readable), staggered sampling (organic but even), tiny letter
bob amplitude, and ambient flora exclusion zone. Sprite count rises to
~150–170; collision is O(n²) but trivial at this scale.
