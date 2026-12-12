export const THRESHOLD = 90;
const RESISTANCE = 0.4;
const MAX_SHIFT = 140;

// How far the content moves for a given finger/wheel pull: heavy resistance, capped
export const shiftFor = pull => (pull > 0 ? Math.min(pull * RESISTANCE, MAX_SHIFT) : 0);

export const progressOf = (pull, threshold = THRESHOLD) => (pull > 0 ? Math.min(pull / threshold, 1) : 0);

export const reached = (pull, threshold = THRESHOLD) => pull >= threshold;

// Scrolled to the very bottom (or nothing to scroll), within a pixel of rounding
export const atBottom = el => el.scrollTop + el.clientHeight >= el.scrollHeight - 1;
