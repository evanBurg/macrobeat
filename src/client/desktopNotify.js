const KEY = "macrobeat:desktopNotifications";

export const desktopNotifySupported = () => typeof window !== "undefined" && "Notification" in window;

export const loadDesktopNotify = () => {
  try {
    return localStorage.getItem(KEY) === "on";
  } catch {
    return false;
  }
};

export const saveDesktopNotify = on => {
  try {
    localStorage.setItem(KEY, on ? "on" : "off");
  } catch {
    // Private mode can refuse storage; the choice then lasts until the page closes
  }
};

// Only worth a popup when the tab is out of sight
export const shouldNotify = ({ enabled, hidden, permission }) => !!enabled && !!hidden && permission === "granted";

const songName = song => (song.Artist ? `${song.Name} - ${song.Artist}` : song.Name);

// A new song this person added just started
export const songNotice = (prevQueueId, song, userID) => {
  if (!song || !song.Name || !userID || song.addedBy !== userID) return null;
  if (song.queueId === prevQueueId) return null;
  return `Your song is on: ${songName(song)}`;
};

const escape = text => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export const mentions = (text, name) => {
  if (!text || !name || !name.trim()) return false;
  return new RegExp(`(^|[^\\w@])@${escape(name.trim())}(?![\\w])`, "i").test(text);
};

// Someone else @mentioned this person in chat
export const mentionNotice = (message, me, fromName) => {
  if (!message || !me || message.from === me.id || !mentions(message.text, me.name)) return null;
  return { title: `${fromName || "Someone"} mentioned you`, body: message.text };
};
