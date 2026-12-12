export const PLACEHOLDER = "/img/music_placeholder.png";

export const hasPicture = image => !!image && image !== PLACEHOLDER;

const byName = (a, b) => String(a).localeCompare(String(b), undefined, { sensitivity: "base", numeric: true });

// Names that start with a letter group under it, everything else under #
export const letterOf = name => {
  const first = String(name || "").trim().charAt(0).normalize("NFD").charAt(0).toUpperCase();
  return /[A-Z]/.test(first) ? first : "#";
};

export const ARTIST_SORTS = [{ key: "plays", label: "Most played" }, { key: "az", label: "A-Z" }];
export const ALBUM_SORTS = [{ key: "recent", label: "Recent" }, { key: "az", label: "A-Z" }, { key: "artist", label: "Artist" }];
export const SONG_SORTS = ALBUM_SORTS;

// `plays` maps an artist name to its play count; artists it doesn't know about count as 0
export const sortArtists = (artists, mode, plays = new Map()) =>
  [...artists].sort((a, b) => (mode === "plays" ? (plays.get(b.Name) || 0) - (plays.get(a.Name) || 0) : 0) || byName(a.Name, b.Name));

// Library lists come oldest first, so the newest additions are at the end
export const sortAlbums = (albums, mode) => {
  const recent = new Map(albums.map(album => [album, Math.max(...album.Songs.map(song => song.addedIndex ?? 0), 0)]));
  return [...albums].sort((a, b) => {
    if (mode === "az") return byName(a.Name, b.Name);
    if (mode === "artist") return byName(a.Artist, b.Artist) || byName(a.Name, b.Name);
    return recent.get(b) - recent.get(a) || byName(a.Name, b.Name);
  });
};

// `songs` is in library order (oldest first); position stands in for the date added
export const sortSongs = (songs, mode) => {
  const position = new Map(songs.map((song, index) => [song, index]));
  return [...songs].sort((a, b) => {
    if (mode === "az") return byName(a.Name, b.Name);
    if (mode === "artist") return byName(a.Artist, b.Artist) || byName(a.Name, b.Name);
    return position.get(b) - position.get(a);
  });
};

// Consecutive songs sharing a first letter, for the A-Z headers
export const sectionsByLetter = (items, nameOf) => {
  const sections = [];
  items.forEach(item => {
    const letter = letterOf(nameOf(item));
    const last = sections[sections.length - 1];
    if (last && last.letter === letter) last.items.push(item);
    else sections.push({ letter, items: [item] });
  });
  return sections;
};

export const totalSeconds = songs => songs.reduce((sum, song) => sum + (song.Length || 0), 0);

// "1 hr 12 min", "23 min" or "45 sec"
export const formatDuration = seconds => {
  if (!seconds || seconds < 1) return "";
  const minutes = Math.round(seconds / 60);
  if (minutes < 1) return `${Math.round(seconds)} sec`;
  if (minutes < 60) return `${minutes} min`;
  const rest = minutes % 60;
  return `${Math.floor(minutes / 60)} hr${rest ? ` ${rest} min` : ""}`;
};

// m:ss for one song
export const formatLength = seconds => {
  if (!seconds || seconds < 1) return "";
  const total = Math.round(seconds);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
};

export const plural = (count, word) => `${count} ${word}${count === 1 ? "" : "s"}`;

export const shuffled = (items, random = Math.random) => {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
};
