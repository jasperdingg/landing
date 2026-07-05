# Underwater Flowers Backdrop — Design Spec

**Date:** 2026-07-04
**Project:** `jasperdingg/landing` (personal landing page for Jasper Ding)
**Scope of this spec:** the interactive backdrop + animation engine only. The
"Jasper Ding" name typography and the four links are a later phase and are
intentionally out of scope here.

## Goal

A single-screen, GPU-accelerated web experience where the visitor feels
**submerged, looking up at a sunlit water surface blanketed in drifting,
photoreal flowers**. Moving the cursor **parts the flowers and sends ripples
across the surface**, making the scene feel alive and slightly interactive.

Success criteria:

- Reads as photorealistic — like looking up through water at real flowers, not a
  CGI/game scene. Photorealism comes from real photographic flower assets, not
  procedural drawing.
- Flowers drift, bob, and slowly rotate on their own (idle motion).
- Cursor parts nearby flowers and emits ripples across the water + flowers.
- Runs at ~60fps on desktop; degrades gracefully on mobile.
- Ships as static files deployable to GitHub Pages on the existing repo.

## Chosen approach

**Photoreal still assets + WebGL ripple displacement + sprite physics.** This was
selected over a looping video (motion is baked, can't be cursor-interactive) and
over full procedural WebGL (hard to make truly photoreal, risks looking
game-like).

### Rendering tech: PixiJS + Vite

- **PixiJS** (2D WebGL) — purpose-built for sprite fields plus a built-in
  displacement filter for ripple/refraction; batches hundreds of sprites at
  60fps. Chosen over Three.js (full 3D is overkill for a layered 2.5D scene) and
  vanilla WebGL/Canvas (would require hand-rolling sprite batching + ripple
  buffers).
- **Vite** — live-reload dev server for iterating on the look; builds to static
  files for GitHub Pages.
- **Plain JavaScript** (no TypeScript) to keep friction low.

## Assets

- **Flowers:** the user provides **transparent-background PNG cut-outs**, dropped
  into `assets/flowers/`. No background-removal/cut-out step is needed in the
  build.
- **Water/background:** owned by the build (user is not providing it).
- **Placeholders:** the repo ships a few placeholder flower PNGs so the engine
  runs end-to-end before the user's final PNGs arrive. Final PNGs swap in with no
  code changes.
- **Manifest:** GitHub Pages cannot list a directory at runtime, so a small build
  script (`scripts/gen-manifest.js`) scans `assets/flowers/` and writes
  `flowers.json`, which the engine loads.

## Layer stack (back → front)

1. **Water base** — bright sunlit "sky-through-water" blue. Default: a
   **procedural gradient + soft sun-glow** (crisp, tiny, easy to retune), since
   flowers cover most of it. Swappable for a photo later.
2. **Caustics / god-rays** — subtle animated light shimmer (additive blend,
   slow-moving) to sell "underwater."
3. **Flower field** — the transparent PNGs, many instances, spread across depth
   layers: back instances smaller/dimmer/softly blurred, front instances
   larger/sharper. The field wraps around edges so it feels endless.
4. **Ripple / refraction** — a displacement filter over water + flowers driven by
   (a) constant gentle ambient "breathing" and (b) cursor ripples.
5. **Surface highlights + vignette** — soft top light, darkened/blurred edges
   (depth-of-field) for the dreamy look.
6. **Name layer** — *later phase, out of scope:* "Jasper Ding" + four links
   (Email, GitHub, LinkedIn, Instagram), above everything.

## Motion & interaction

- **Idle drift** — each flower eases along a gentle vector + sinusoidal bob +
  slow spin.
- **Ambient wobble** — the whole scene continuously distorts slightly, like water
  breathing.
- **Cursor repulsion** — flowers within a radius of the pointer are pushed
  radially outward with distance falloff, then spring back when the pointer
  leaves. This is the "flowers part around my cursor" effect.
- **Cursor ripples** — pointer movement injects expanding, decaying ripples into
  the displacement field, warping the water and nearby flowers. Touch-supported
  on mobile.
- **Accessibility / perf defaults** — `prefers-reduced-motion` reduces to a
  calm/near-static lush image; flower count scales down on small screens.

## Look defaults (approved)

- **Water base:** procedural sunny-blue.
- **Flower coverage:** dense, like the reference (lots of overlap, gaps of water
  showing through).
- **Mood:** bright and sunny, like the reference image.

All of the above are exposed as tunables in `config.js` so they can be adjusted
without touching engine code.

## Project structure

```
landing/
  index.html
  src/
    main.js            # bootstrap Pixi app, load assets, run the loop
    config.js          # tunables: density, colors, speeds, radii, strengths
    scene/
      water.js         # base gradient + sun-glow
      caustics.js      # animated light shimmer / god-rays
      flowers.js       # flower field: spawn, drift, bob, depth layering, wrap
      ripples.js       # displacement/ripple system (ambient + cursor)
      vignette.js      # surface highlights + vignette + depth-of-field
    input/
      pointer.js       # pointer/touch → ripple injection + flower repulsion
  assets/
    flowers/           # user drops transparent PNG cut-outs here
    textures/          # caustics/noise/displacement maps (provided by build)
  scripts/
    gen-manifest.js    # scans assets/flowers → flowers.json
  package.json
  vite.config.js
```

## Build phases (each independently viewable)

1. **Water backdrop** — base + caustics + vignette + ambient wobble (beautiful
   even with no flowers).
2. **Flower field** — load PNGs via manifest, drift/bob/rotate, depth layering,
   edge wrap.
3. **Interactivity** — cursor ripples + flower repulsion; touch support.
4. **Polish** — mobile/small-screen scaling, `prefers-reduced-motion`, perf
   tuning, config knobs.
5. **Later (out of scope here)** — "Jasper Ding" typography + the four links.

## Deployment

Vite build produces static files. Deployed to GitHub Pages on the existing
`jasperdingg/landing` repo, with Vite `base` set for the repo path. Commit
locally through the phases; push/deploy when the user asks.

## Non-goals

- No name/typography work in this spec (later phase).
- No true 3D scene (2.5D depth faking is sufficient).
- No CMS/backend — fully static.
- No user-facing controls UI; tuning happens in `config.js`.
