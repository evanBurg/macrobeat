const AVATAR = 36;
const TAIL = 6;
const MAX_TEXT_W = 190;
const MIN_TEXT_W = 70;
const CHAR_W = 7.6;
const LINE_H = 18;
const PAD_X = 24;
const PAD_Y = 16;
const DRAWING_W = 170;
const drawingRatio = drawing => (drawing.w > 0 && drawing.h > 0 ? drawing.h / drawing.w : 0.75);

// How much room a speech bubble and its avatar take. Close enough to place it before it renders.
export const unitSize = status => {
  const text = (status && status.text) || "";
  const drawing = !!(status && status.drawing);
  const drawingH = drawing ? DRAWING_W * drawingRatio(status.drawing) : 0;
  const bubbleW = drawing ? DRAWING_W + PAD_X : Math.min(MAX_TEXT_W, Math.max(MIN_TEXT_W, Math.ceil(text.length * CHAR_W) + PAD_X));
  const lines = text ? Math.max(1, Math.ceil((text.length * CHAR_W) / (bubbleW - PAD_X))) : 0;
  const bubbleH = PAD_Y + lines * LINE_H + (drawing ? drawingH + (text ? 6 : 0) : 0);
  return { w: AVATAR + TAIL + bubbleW, h: Math.max(AVATAR, bubbleH), bubbleW };
};

export const overlaps = (a, b, gap = 0) => a.left < b.left + b.w + gap && b.left < a.left + a.w + gap && a.top < b.top + b.h + gap && b.top < a.top + a.h + gap;

// A random spot inside `area` that clears every obstacle and every unit already placed, or null
export const placeUnit = ({ size, area, obstacles = [], rng = Math.random, tries = 40, gap = 10 }) => {
  const spanX = area.w - size.w;
  const spanY = area.h - size.h;
  if (spanX < 0 || spanY < 0) return null;
  for (let i = 0; i < tries; i++) {
    const rect = { left: Math.round(area.left + rng() * spanX), top: Math.round(area.top + rng() * spanY), w: size.w, h: size.h };
    if (!obstacles.some(o => overlaps(rect, o, gap))) return rect;
  }
  return null;
};

// Whoever was shown longest ago goes next, so everyone gets a turn. `shown` maps id to a counter.
export const pickNext = (ids, shown, busy = new Set()) =>
  ids
    .filter(id => !busy.has(id))
    .reduce((best, id) => (best === null || (shown[id] ?? -1) < (shown[best] ?? -1) ? id : best), null);
