export const SLOP = 10;

// Which way a touch is heading once it has moved far enough to tell: "x", "y", or null while undecided
export const axisOf = (dx, dy, slop = SLOP) => (Math.hypot(dx, dy) < slop ? null : Math.abs(dx) > Math.abs(dy) ? "x" : "y");
