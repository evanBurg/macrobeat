// Loose title key: case, accents, brackets and "- Remastered" style tails don't matter
export const titleKey = title =>
  String(title ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/\s+-\s+.*$/, "")
    .replace(/[([].*?[)\]]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

// Tracks of the full album that the library doesn't hold yet
export const missingTracks = (tracks, librarySongs) => {
  const have = new Set(librarySongs.map(song => titleKey(song.Name)));
  const seen = new Set();
  return tracks.filter(track => {
    const key = titleKey(track.Name);
    if (!key || have.has(key) || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
};

export const hasRealAlbum = album => !!album.Name && album.Name.toLowerCase() !== "unknown" && !!album.Artist && album.Artist.toLowerCase() !== "unknown";

// Exact title, so "No Angel (SOPHIE Demo)" on disc 2 doesn't line up with "No Angel" on disc 1
const exactKey = title =>
  String(title ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

const idKey = song => (song.ID ? `${song.Type}|${song.ID}` : "");

const firstIndex = (tracks, keyOf) => {
  const index = new Map();
  tracks.forEach((track, i) => {
    const key = keyOf(track);
    if (key && !index.has(key)) index.set(key, i);
  });
  return index;
};

// Library songs in the real album's track order, matched by id, then exact title, then loose title; songs the tracklist doesn't know keep their place at the end
export const orderByTracklist = (songs, tracks) => {
  if (tracks.length === 0) return songs;
  const keys = [idKey, song => exactKey(song.Name), song => titleKey(song.Name)];
  const indexes = keys.map(keyOf => [keyOf, firstIndex(tracks, keyOf)]);
  const at = song => {
    for (const [keyOf, index] of indexes) {
      const key = keyOf(song);
      if (key && index.has(key)) return index.get(key);
    }
    return Infinity;
  };
  return songs
    .map((song, index) => ({ song, index }))
    .sort((a, b) => at(a.song) - at(b.song) || a.index - b.index)
    .map(entry => entry.song);
};

export const prefersPlex = songs => songs.some(song => song.Type === "plex");
