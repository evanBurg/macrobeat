export const GROUP_MS = 3 * 60 * 1000;
export const MAX_CHARS = 500;

export const dayKeyOf = ms => {
  const d = new Date(ms);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
};

// Consecutive messages from one sender, to the same audience, within 3 minutes of each other share a group
// The first unread message (breakAt) always starts a group so the New messages line can sit above it
export const groupMessages = (items, breakAt = null) =>
  items.reduce((groups, message) => {
    const group = groups[groups.length - 1];
    const last = group && group.items[group.items.length - 1];
    const joins =
      last &&
      message.id !== breakAt &&
      last.from === message.from &&
      last.to === message.to &&
      message.createdAt - last.createdAt <= GROUP_MS &&
      dayKeyOf(last.createdAt) === dayKeyOf(message.createdAt);
    if (joins) group.items.push(message);
    else groups.push({ id: message.id, from: message.from, to: message.to, createdAt: message.createdAt, items: [message] });
    return groups;
  }, []);

const byTime = (a, b) => a.createdAt - b.createdAt;

// Adds messages that aren't there yet and keeps the timeline in order
export const mergeMessages = (items, incoming) => {
  const have = new Set(items.map(m => m.id));
  const fresh = incoming.filter(m => !have.has(m.id));
  return fresh.length ? [...items, ...fresh].sort(byTime) : items;
};

// The oldest message someone else sent after your read mark, or null when you are caught up
export const firstUnread = (items, readUpTo, userID) => items.find(m => m.from !== userID && m.createdAt > readUpTo)?.id ?? null;

export const removeMessage = (items, id) => items.filter(m => m.id !== id);

// The author can always delete; hosts only room messages, never whispers
export const canDelete = (message, userID, isHost) => message.from === userID || (isHost && message.to === null);

export const whisperLabel = (message, userID, nameOf) => (message.from === userID ? `whispered to ${nameOf(message.to)}` : "whispered to you");

export const hasContent = (text, drawing) => !!text.trim() || !!drawing;
