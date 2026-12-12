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
