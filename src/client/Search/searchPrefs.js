export const PLATFORMS = [
  { label: "YT Music", value: "ytmusic", icon: "fas fa-compact-disc" },
  { label: "Deezer", value: "deezer", icon: "fas fa-music" },
  { label: "YouTube", value: "youtube", icon: "fab fa-youtube" },
  { label: "SoundCloud", value: "soundcloud", icon: "fab fa-soundcloud" },
  { label: "Plex", value: "plex", icon: "fas fa-server" }
];

// Plex only shows up when the server has one set up
export const platformsFor = ({ plex }) => PLATFORMS.filter(p => p.value !== "plex" || plex);

const PLATFORM_KEY = "macrobeat.searchPlatform";
const RECENT_KEY = "macrobeat.recentSearches";
const MAX_RECENT = 8;

const read = (storage, key) => {
  try {
    return storage.getItem(key);
  } catch {
    return null;
  }
};

const write = (storage, key, value) => {
  try {
    storage.setItem(key, value);
  } catch {
    // Private mode or a full quota: the choice just doesn't stick
  }
};

// A remembered platform that is gone falls back to the first one on offer
export const pickPlatform = (stored, available) => {
  const values = available.map(p => p.value);
  return values.includes(stored) ? stored : values[0];
};

export const loadPlatform = storage => read(storage, PLATFORM_KEY);
export const savePlatform = (storage, value) => write(storage, PLATFORM_KEY, value);

export const loadRecents = storage => {
  try {
    const list = JSON.parse(read(storage, RECENT_KEY));
    return Array.isArray(list) ? list.filter(q => typeof q === "string").slice(0, MAX_RECENT) : [];
  } catch {
    return [];
  }
};

// Newest first, one entry per query however it was capitalised
export const addRecent = (storage, query) => {
  const text = query.trim();
  if (text.length < 2) return loadRecents(storage);
  const rest = loadRecents(storage).filter(q => q.toLowerCase() !== text.toLowerCase());
  const next = [text, ...rest].slice(0, MAX_RECENT);
  write(storage, RECENT_KEY, JSON.stringify(next));
  return next;
};

export const clearRecents = storage => write(storage, RECENT_KEY, "[]");
