// What is picked in a list. `entries` keep the order they were picked in.
export const NONE = { entries: [], scope: null };

export const songKey = song => song.queueId || `${song.Type || ""}:${song.ID}`;

export const isPicked = (selection, key) => selection.entries.some(entry => entry.key === key);

export const songsOf = selection => selection.entries.map(entry => entry.song);

// Picking from two different lists drops the scope, so Select all only shows for one list
export const toggleEntry = (selection, song, scope = null) => {
  const key = songKey(song);
  if (isPicked(selection, key)) {
    const entries = selection.entries.filter(entry => entry.key !== key);
    return entries.length ? { ...selection, entries } : NONE;
  }
  const same = selection.entries.length === 0 || (selection.scope && scope && selection.scope.id === scope.id);
  return { entries: [...selection.entries, { key, song }], scope: same ? scope : null };
};

// Everything the picked rows' list holds, keeping what was picked first
export const selectAllEntries = selection => {
  if (!selection.scope) return selection;
  const entries = [...selection.entries];
  const seen = new Set(entries.map(entry => entry.key));
  selection.scope.songs.forEach(song => {
    const key = songKey(song);
    if (seen.has(key)) return;
    seen.add(key);
    entries.push({ key, song });
  });
  return { ...selection, entries };
};

export const allPicked = selection => !!selection.scope && selection.scope.songs.every(song => isPicked(selection, songKey(song)));

// Playlist positions of the picked songs, whatever order they were picked in
export const positionsOf = (songs, tracks) => {
  const keys = new Set(songs.map(songKey));
  return tracks.reduce((found, track, index) => (keys.has(songKey(track)) ? [...found, index] : found), []);
};
