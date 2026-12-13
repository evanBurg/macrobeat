const SOURCES = {
  youtube: "YouTube",
  soundcloud: "SoundCloud",
  bandcamp: "Bandcamp",
  spotify: "Spotify",
  deezer: "Deezer",
  plex: "Plex",
  url: "Link"
};

const known = value => (value && value.trim() && value.trim().toLowerCase() !== "unknown" ? value.trim() : "");

export const sourceLabel = song => SOURCES[String(song && song.Type).toLowerCase()] || "";

// The artist, or where the song comes from when nobody knows who made it
export const artistLine = song => known(song && song.Artist) || sourceLabel(song);

// The album, unless nobody knows it
export const albumLine = song => known(song && song.Album);

// "Artist • Album", leaving out whichever is missing
export const detailLine = song => [known(song && song.Artist), known(song && song.Album)].filter(Boolean).join(" • ") || sourceLabel(song);
