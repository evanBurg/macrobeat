import Album from "../View Models/Album";
import Song from "../View Models/Song";

const ALBUM_PLATFORMS = ["ytmusic", "deezer", "plex"];

export const hasAlbums = platform => ALBUM_PLATFORMS.includes(platform);

// A remote album lists every track it came with, and is flagged so the page skips library-only extras
export const albumFromResponse = ({ title, artist, image, tracks }) => {
  // The album page groups by album name, so every track carries this album's title
  const songs = (tracks || []).map(track => new Song({ ...track, album: title }, track.source));
  const album = new Album(title, artist, image, songs);
  album.remote = true;
  return album;
};
