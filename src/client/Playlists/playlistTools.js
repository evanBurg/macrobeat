import { createTimeFormats } from "../Components/time";

export const KEEP_DAYS = 30;
export const MAX_ADD = 200;

// "2026-12-09" as that local day's midnight, not UTC
export const dayStart = day => {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(y, m - 1, d).getTime();
};

// Today, Yesterday, then like Sat, Dec 6
export const createDayTools = (locale, now = () => Date.now()) => {
  const { formatDay, daysAgo } = createTimeFormats(locale);

  const dayName = (day, at = now()) => {
    const ago = daysAgo(dayStart(day), at);
    return ago === 0 ? "Today" : ago === 1 ? "Yesterday" : formatDay(dayStart(day));
  };

  // Unsaved days drop out 30 days after they happened
  const daysLeft = (day, at = now()) => Math.max(0, KEEP_DAYS - daysAgo(dayStart(day), at));

  const expiryText = (day, at = now()) => {
    const left = daysLeft(day, at);
    return left <= 0 ? "Expires today" : `Expires in ${left} ${left === 1 ? "day" : "days"}`;
  };

  return { dayName, daysLeft, expiryText };
};

export const { dayName, daysLeft, expiryText } = createDayTools(undefined);

// The new track at index i is the old track at order[i]
export const reorderOrder = (length, from, to) => {
  const order = Array.from({ length }, (_, i) => i);
  const [moved] = order.splice(from, 1);
  order.splice(to, 0, moved);
  return order;
};

export const applyOrder = (items, order) => order.map(i => items[i]);

export const canEditPlaylist = (playlist, userID, isHost) => !!playlist && (isHost || (!!playlist.createdBy && playlist.createdBy.id === userID));

const FIELDS = ["ID", "Type", "Name", "Artist", "Album", "Image", "ArtistImage", "Length"];

// What the server wants for a song, without queue or playlist extras
export const toTrack = song => Object.fromEntries(FIELDS.filter(key => song[key] !== undefined).map(key => [key, song[key]]));

export const chunk = (list, size = MAX_ADD) => Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, (i + 1) * size));

// The covers a 2x2 collage shows, repeating when there are fewer than four
export const collageTiles = covers => {
  const list = (covers || []).filter(Boolean).slice(0, 4);
  if (list.length <= 1) return list;
  return Array.from({ length: 4 }, (_, i) => list[i % list.length]);
};

const known = value => (value && value.trim() && value.trim().toLowerCase() !== "unknown" ? value.trim() : "");

// One "Artist - Title" per line, the way playlist transfer tools read them
export const songListText = tracks => tracks.map(track => [known(track.Artist), track.Name].filter(Boolean).join(" - ")).join("\n");

// "Songs 51 to 100" for one part of an export; a single part just says "Open in YouTube"
export const partLabel = (part, parts) => (parts.length === 1 ? "Open in YouTube" : `Open songs ${part.from + 1} to ${part.from + part.count}`);
