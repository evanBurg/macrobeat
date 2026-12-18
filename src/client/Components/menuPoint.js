const FRESH_MS = 500;
let point = null;

// A right-click remembers where it happened so the menu it opens can pop up there
export const rememberPoint = (x, y, now = Date.now()) => {
  point = { x, y, at: now };
};

export const takePoint = (now = Date.now()) => {
  const found = point && now - point.at <= FRESH_MS ? { x: point.x, y: point.y } : null;
  point = null;
  return found;
};

// Opens down and right of the pointer, flipping or clamping so it stays on screen
export const placeMenu = ({ x, y, width, height, viewW, viewH, margin = 8 }) => {
  const left = x + width + margin > viewW ? x - width : x;
  const top = y + height + margin > viewH ? y - height : y;
  return {
    left: Math.max(margin, Math.min(left, viewW - width - margin)),
    top: Math.max(margin, Math.min(top, viewH - height - margin))
  };
};

// True for a right-click from a real mouse, so phones keep their long-press behaviour
export const isMouseMenu = (e, lastPointer) => (e.nativeEvent?.pointerType || lastPointer) === "mouse";
