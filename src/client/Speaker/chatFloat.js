export const CHAT_FLOAT_MS = 20000;
export const MAX_CHAT_FLOATING = 6;
// A lane's next bubble waits this long after the last one started so they never overlap
export const CHAT_GAP_MS = 5000;
const SLOTS = 3;
const MAX_CHARS = 140;
const LANES = [3, 34]; // the right lane plus the widest bubble (28vw) stays left of the QR column

// Newest last; the oldest drop off so the screen never fills with text
export const withChat = (list, item, max = MAX_CHAT_FLOATING) => [...list, item].slice(-max);

// Which lane the next bubble takes, and how long it waits so it starts clear of the last one there
export const placeChat = (lastStarts, now) => {
  const ready = lastStarts.map(at => Math.max(now, at + CHAT_GAP_MS));
  const lane = ready.indexOf(Math.min(...ready));
  return { lane, delay: Math.round(ready[lane] - now) };
};

// A room message as a floating bubble, or null for whispers and empty messages.
// Bubbles alternate between two lanes in the left two thirds, clear of the QR code and of each other.
export const chatFloatOf = (message, id, random = Math.random, place = { lane: id % LANES.length, delay: 0 }) => {
  if (!message || message.to) return null;
  const text = typeof message.text === "string" ? message.text.trim() : "";
  if (!text && !message.drawing) return null;
  return {
    id,
    from: message.from,
    text: text.length > MAX_CHARS ? `${text.slice(0, MAX_CHARS - 1)}…` : text,
    drawing: message.drawing || null,
    left: LANES[place.lane] + Math.round(random() * 4),
    delay: place.delay,
    slot: Math.floor(id / LANES.length) % SLOTS,
    drift: Math.round((random() - 0.5) * 80)
  };
};
