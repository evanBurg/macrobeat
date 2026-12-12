import { NIGHT_GAP_MS } from "../History/groupNights";

// The last song has finished and nothing is waiting behind it
export const isQueueEnded = (status, queue, currentSong) => status === "ended" && currentSong >= 0 && !!queue[currentSong] && !queue[currentSong + 1];

// "23 songs tonight · most added by kev" from history items (newest first), or "" when tonight has no plays
export const tonightRecap = (items, now = Date.now(), gap = NIGHT_GAP_MS) => {
  if (!items || items.length === 0 || now - items[0].startedAt > gap) return "";
  const night = [items[0]];
  for (let i = 1; i < items.length && items[i - 1].startedAt - items[i].startedAt <= gap; i++) night.push(items[i]);
  const counts = new Map();
  night.forEach(item => item.addedBy && item.addedBy.name && counts.set(item.addedBy.name, (counts.get(item.addedBy.name) || 0) + 1));
  const top = [...counts.entries()].sort((a, b) => b[1] - a[1])[0];
  const songs = `${night.length} ${night.length === 1 ? "song" : "songs"} tonight`;
  return top ? `${songs} · most added by ${top[0]}` : songs;
};
