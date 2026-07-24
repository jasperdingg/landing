// The opening moment: pure timeline math, 0..duration seconds in, 0..1
// channel values out. Smoothstep everywhere so nothing snaps.
const smooth = (t) => { const c = Math.max(0, Math.min(1, t)); return c * c * (3 - 2 * c); };
const span = (t, [a, b], dur) => smooth((t / dur - a) / (b - a));

export function entrancePhases(t, cfg) {
  const e = cfg.entrance;
  return {
    cover: 1 - smooth(t / (e.duration * e.coverEnd)),
    rays: span(t, e.raysSpan, e.duration),
    name: span(t, e.nameSpan, e.duration),
    done: t >= e.duration,
  };
}

export function padReveal(t, index, total, cfg) {
  const e = cfg.entrance;
  const [a, b] = e.padsSpan;
  const spanLen = (b - a) * e.duration;
  const stagger = total > 1 ? index / (total - 1) : 0;
  const start = a * e.duration + stagger * spanLen * 0.55;
  return smooth((t - start) / (spanLen * 0.45));
}
