// The pond's one living surface. Pure math (no pixi): composes ambient
// swells, the active ripple rings, fish bulges and gust fronts into a
// height field every floating object rides. Coordinates are screen px.
import { rippleRadius, rippleAlpha } from '../input/ripples.js';

const TWO_PI = Math.PI * 2;

export function createWaterField(cfg) {
  // normalize ambient wave directions once
  const ambient = cfg.waterField.ambient.map((w) => {
    const len = Math.hypot(w.dirX, w.dirY) || 1;
    return { ...w, dirX: w.dirX / len, dirY: w.dirY / len };
  });

  const field = {
    time: 0,
    ripples: [],
    bulges: [],
    gusts: [],
    cfg,
    update(dtSec) {
      field.time += dtSec;
      // gusts age here (Task 3); ripples/bulges are re-set each frame
    },
    setRipples(ripples) { field.ripples = ripples; },
    setBulges(bulges) { field.bulges = bulges; },
    spawnGust() {}, // Task 3
    heightAt(x, y) {
      let h = 0;
      for (const w of ambient) {
        const phase = ((x * w.dirX + y * w.dirY) - w.speed * field.time) * (TWO_PI / w.wavelength);
        h += w.amp * Math.sin(phase);
      }
      const sigma = cfg.ripples.ring.thickness;
      const cull = sigma * 3;
      const ampPx = cfg.waterField.rippleAmpPx;
      for (const r of field.ripples) {
        const d = Math.hypot(x - r.x, y - r.y);
        const q = d - rippleRadius(r, cfg);
        if (q > cull || q < -cull) continue; // spatial cull: outside the ring band
        const a = rippleAlpha(r, cfg);
        if (a <= 0) continue;
        const n = q / sigma;
        // damped oscillation across the band: crest with a trailing trough
        h += ampPx * a * Math.exp(-n * n) * Math.cos(n * 2.2);
      }
      return h;
    },
    slopeAt(x, y) {
      const e = cfg.waterField.slopeEpsilon;
      return {
        x: (field.heightAt(x + e, y) - field.heightAt(x - e, y)) / (2 * e),
        y: (field.heightAt(x, y + e) - field.heightAt(x, y - e)) / (2 * e),
      };
    },
    flowAt() { return { x: 0, y: 0 }; }, // gust push, Task 3
  };
  return field;
}
