const keyOf = song => `${song.source}:${song.id}`;

// Changed songs keep their spot, new ones go on the end (the server keeps the library in the order songs were added)
export const applyLibraryDelta = (songs, { upserts = [], removed = [] }) => {
  const gone = new Set(removed);
  const changed = new Map(upserts.map(song => [keyOf(song), song]));
  const next = songs.filter(song => !gone.has(keyOf(song))).map(song => {
    const update = changed.get(keyOf(song));
    if (update) changed.delete(keyOf(song));
    return update || song;
  });
  return [...next, ...changed.values()];
};
