export const CHAT_FLOAT_MS = 7000;
export const MAX_CHAT_FLOATING = 4;
const MAX_CHARS = 140;
const LANES = [4, 40]; // further apart than the widest bubble (34vw)

// Newest last; the oldest drop off so the screen never fills with text
export const withChat = (list, item, max = MAX_CHAT_FLOATING) => [...list, item].slice(-max);

// A room message as a floating bubble, or null for whispers and empty messages.
// Bubbles alternate between two lanes in the left two thirds, clear of the QR code and of each other.
export const chatFloatOf = (message, id, random = Math.random) => {
  if (!message || message.to) return null;
  const text = typeof message.text === "string" ? message.text.trim() : "";
  if (!text && !message.drawing) return null;
  return {
    id,
    from: message.from,
    text: text.length > MAX_CHARS ? `${text.slice(0, MAX_CHARS - 1)}…` : text,
    drawing: message.drawing || null,
    left: LANES[id % LANES.length] + Math.round(random() * 4),
    drift: Math.round((random() - 0.5) * 80)
  };
};
