export const WIDTH = 256;
export const HEIGHT = 192;
// 128 was the old 2:1 pad; drawings made on it, and phones still running it, keep working
export const HEIGHTS = [128, HEIGHT];
export const PALETTE_SIZE = 8;
export const SIZES = [1, 2, 4];
export const MAX_POINTS = 2000;
export const MAX_STROKES = 200;
export const MAX_BYTES = 24 * 1024;

const fail = message => ({ ok: false, message });

const validStroke = height => stroke =>
  !!stroke &&
  typeof stroke === `object` &&
  Number.isInteger(stroke.c) &&
  stroke.c >= 0 &&
  stroke.c < PALETTE_SIZE &&
  SIZES.includes(stroke.s) &&
  Array.isArray(stroke.p) &&
  stroke.p.length >= 2 &&
  stroke.p.length % 2 === 0 &&
  stroke.p.every((n, i) => Number.isInteger(n) && n >= 0 && n <= (i % 2 ? height : WIDTH));

// Returns `{ ok, drawing }` with only the known fields kept, or `{ ok: false, message }`
export const parseDrawing = value => {
  if (!value || typeof value !== `object` || value.w !== WIDTH || !HEIGHTS.includes(value.h)) return fail(`That drawing isn't the right size`);
  if (!Array.isArray(value.strokes) || !value.strokes.length) return fail(`That drawing is empty`);
  if (value.strokes.length > MAX_STROKES) return fail(`That drawing has too many strokes`);
  if (JSON.stringify(value).length > MAX_BYTES) return fail(`That drawing is too big`);
  if (!value.strokes.every(validStroke(value.h))) return fail(`That drawing isn't valid`);
  const points = value.strokes.reduce((sum, stroke) => sum + stroke.p.length / 2, 0);
  if (points > MAX_POINTS) return fail(`That drawing has too many points`);
  const drawing = { w: WIDTH, h: value.h, strokes: value.strokes.map(({ c, s, p }) => ({ c, s, p })) };
  return JSON.stringify(drawing).length > MAX_BYTES ? fail(`That drawing is too big`) : { ok: true, drawing };
};

export const parseStored = json => (json ? JSON.parse(json) : null);
