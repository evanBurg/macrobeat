export const DRAG_SLOP = 5;
export const PAGE = 0.8;
const FRICTION = 0.95;
const FRAME_MS = 16;
const MIN_SPEED = 0.02;
const STALE_MS = 80;

// A press that travelled further than this is a drag, so the click after it is swallowed
export const passedSlop = (dx, dy) => Math.hypot(dx, dy) > DRAG_SLOP;

export const edges = (scrollLeft, scrollWidth, clientWidth) => ({
  atStart: scrollLeft <= 1,
  atEnd: scrollLeft + clientWidth >= scrollWidth - 1
});

// Velocity in px per ms, smoothed so one jittery move doesn't fling the row
export const blendVelocity = (prev, dx, dt) => {
  if (dt <= 0) return prev;
  return 0.8 * (dx / dt) + 0.2 * prev;
};

// A release after the mouse sat still shouldn't coast
export const releaseVelocity = (v, sinceLastMove) => (sinceLastMove > STALE_MS ? 0 : v);

export const stepMomentum = (v, dt) => {
  const next = v * Math.pow(FRICTION, dt / FRAME_MS);
  return { v: Math.abs(next) < MIN_SPEED ? 0 : next, dx: v * dt };
};
