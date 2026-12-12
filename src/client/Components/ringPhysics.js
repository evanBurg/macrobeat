// Maths for the endless avatar ring. Positions are in bubbles: 0 is the first face, 1 the next, and so on
// forever in both directions; face = wrap(slot, count).

// How long a glide takes to settle, as in iOS-style kinetic scrolling
export const TIME_CONSTANT = 325;

export const wrap = (slot, count) => ((slot % count) + count) % count;

// The slot showing face `index` that is closest to `pos`, so moves take the short way round
export const nearestSlot = (pos, index, count) => {
  const base = Math.round(pos) - wrap(Math.round(pos), count) + index;
  return [base - count, base, base + count].reduce((a, b) => (Math.abs(b - pos) < Math.abs(a - pos) ? b : a));
};

// Where a fling with `velocity` (bubbles per ms) comes to rest, landing on a whole bubble
export const flingTarget = (pos, velocity) => Math.round(pos + velocity * TIME_CONSTANT);

// Exponential ease from `from` to `to`: starts at the fling's own speed and slows smoothly to a stop
export const glide = (from, to, elapsed) => to + (from - to) * Math.exp(-elapsed / TIME_CONSTANT);

// Velocity from recent pointer samples [{ t, x }], in px per ms; only the last `window` ms count
export const velocityOf = (samples, window = 100) => {
  if (samples.length < 2) return 0;
  const last = samples[samples.length - 1];
  const first = samples.find(sample => last.t - sample.t <= window) || samples[0];
  const dt = last.t - first.t;
  return dt > 0 ? (last.x - first.x) / dt : 0;
};

// Bubbles grow toward the middle and shrink and fade toward the edges
export const bubbleLook = distance => {
  const d = Math.abs(distance);
  return {
    scale: 1.55 - Math.min(d, 1) * 0.55 - Math.max(d - 1, 0) * 0.1,
    opacity: Math.max(0, 1 - Math.max(d - 0.6, 0) * 0.3)
  };
};
