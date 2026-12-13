// The drawing format shared by statuses and chat (see docs/social-and-playlists-api.md)
export const WIDTH = 256;
export const HEIGHT = 192;
export const MAX_POINTS = 2000;
export const MAX_STROKES = 200;
export const MAX_BYTES = 24 * 1024;

export const PALETTE = ["#ffffff", "#ff5d6c", "#ffa24a", "#ffe14d", "#5ee08a", "#4dd8e6", "#6c8cff", "#d77bff"];
export const SIZES = [1, 2, 4];
// Line width in logical pixels for each brush size
export const BRUSH = { 1: 1.5, 2: 3, 4: 6 };

// Height over width, so old 2:1 drawings keep their shape next to new 4:3 ones
export const shapeOf = drawing => {
  const w = drawing && drawing.w > 0 ? drawing.w : WIDTH;
  const h = drawing && drawing.h > 0 ? drawing.h : HEIGHT;
  return { w, h, ratio: h / w };
};

export const pointCount = strokes => strokes.reduce((sum, stroke) => sum + stroke.p.length / 2, 0);

// Null when there is nothing to send
export const toDrawing = strokes => (strokes.length ? { w: WIDTH, h: HEIGHT, strokes: strokes.map(({ c, s, p }) => ({ c, s, p: [...p] })) } : null);

export const fromDrawing = drawing => (drawing && Array.isArray(drawing.strokes) ? drawing.strokes.map(({ c, s, p }) => ({ c, s, p: [...p] })) : []);

export const bytesOf = strokes => JSON.stringify(toDrawing(strokes) || {}).length;

export const withinLimits = strokes => strokes.length <= MAX_STROKES && pointCount(strokes) <= MAX_POINTS && bytesOf(strokes) <= MAX_BYTES;

export const clampPoint = (x, y) => [Math.min(WIDTH, Math.max(0, Math.round(x))), Math.min(HEIGHT, Math.max(0, Math.round(y)))];

// Eases toward the pointer so wobbly fingers draw calmer lines
export const smoothPoint = (last, next, ease = 0.5) => [last[0] + (next[0] - last[0]) * ease, last[1] + (next[1] - last[1]) * ease];

const gap = (px, py, ax, ay, bx, by) => {
  const dx = bx - ax;
  const dy = by - ay;
  const len = dx * dx + dy * dy;
  const t = len === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
};

// Ramer-Douglas-Peucker on a flat [x0, y0, x1, y1, ...] list, keeping both ends
export const simplify = (p, epsilon = 0.8) => {
  const n = p.length / 2;
  if (n <= 2) return [...p];
  const keep = new Array(n).fill(false);
  keep[0] = keep[n - 1] = true;
  const walk = (from, to) => {
    let far = 0;
    let at = -1;
    for (let i = from + 1; i < to; i++) {
      const d = gap(p[i * 2], p[i * 2 + 1], p[from * 2], p[from * 2 + 1], p[to * 2], p[to * 2 + 1]);
      if (d > far) {
        far = d;
        at = i;
      }
    }
    if (at > 0 && far > epsilon) {
      keep[at] = true;
      walk(from, at);
      walk(at, to);
    }
  };
  walk(0, n - 1);
  return p.filter((_, i) => keep[Math.floor(i / 2)]);
};

// A lone point is a dot, so it is drawn as a zero-length line
export const strokePath = ({ p }) => {
  const parts = [`M${p[0]} ${p[1]}`];
  for (let i = 2; i < p.length; i += 2) parts.push(`L${p[i]} ${p[i + 1]}`);
  if (p.length === 2) parts.push(`L${p[0]} ${p[1]}`);
  return parts.join("");
};

// Whether the eraser at (x, y) touches this stroke
export const hitsStroke = ({ p, s }, x, y, radius) => {
  const reach = radius + BRUSH[s] / 2;
  if (p.length === 2) return Math.hypot(x - p[0], y - p[1]) <= reach;
  for (let i = 0; i + 3 < p.length; i += 2) {
    if (gap(x, y, p[i], p[i + 1], p[i + 2], p[i + 3]) <= reach) return true;
  }
  return false;
};
