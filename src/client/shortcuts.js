const TYPING = ["INPUT", "TEXTAREA", "SELECT"];
const CONTROLS = ["BUTTON", "A"];
const CONTROL_ROLES = ["button", "switch", "radio", "checkbox", "slider", "tab", "menuitem", "option"];
const VOLUME_STEP = 5;

const role = el => (el && el.getAttribute ? el.getAttribute("role") || "" : "");

export const isTyping = el => !!el && (TYPING.includes(el.tagName) || !!el.isContentEditable);

// Space and arrows already mean something on a focused button or slider
const isControl = el => !!el && (CONTROLS.includes(el.tagName) || CONTROL_ROLES.includes(role(el)));

// The action a key press maps to, or null when the page should handle it as usual
export const shortcutFor = (e, { isHost, canPause }) => {
  if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || isTyping(e.target)) return null;
  if (e.key === "/") return "search";
  if (e.shiftKey || isControl(e.target)) return null;
  if (e.key === " " || e.code === "Space") return canPause ? "playPause" : null;
  if (e.key === "ArrowRight") return isHost ? "next" : null;
  if (e.key === "ArrowLeft") return isHost ? "prev" : null;
  return null;
};

const URL_PATTERN = /^https?:\/\/\S+$/i;

// The first web link in a drop, from a uri-list (which can carry # comments) or plain text
export const droppedUrl = getData => {
  const lines = [getData("text/uri-list"), getData("text/plain")]
    .flatMap(text => String(text || "").split(/\r?\n/))
    .map(line => line.trim())
    .filter(line => line && !line.startsWith("#"));
  return lines.find(line => URL_PATTERN.test(line)) || null;
};

export const carriesLink = types => {
  const list = [...(types || [])];
  return !list.includes("Files") && (list.includes("text/uri-list") || list.includes("text/plain"));
};

export const wheelVolume = (volume, deltaY) => {
  if (!deltaY) return volume;
  const next = (Number(volume) || 0) + (deltaY < 0 ? VOLUME_STEP : -VOLUME_STEP);
  return Math.max(0, Math.min(100, next));
};
