import { isHttpUrl } from "./util.js";

export const TRACK_FIELDS = [`ID`, `Type`, `Name`, `Artist`, `Album`, `Image`, `ArtistImage`, `Length`];
export const PLAYABLE = [`youtube`, `soundcloud`, `bandcamp`, `spotify`, `deezer`, `plex`, `url`];

export const cleanTrack = song => {
  if (!song || !song.ID || !PLAYABLE.includes(song.Type)) return null;
  if (song.Type === `url` && !isHttpUrl(song.ID)) return null;
  const track = {};
  TRACK_FIELDS.forEach(field => {
    if (song[field] !== undefined) track[field] = song[field];
  });
  return track;
};

export const cleanTracks = songs => (Array.isArray(songs) ? songs.map(cleanTrack).filter(Boolean) : []);

export const trackKey = track => `${track.Type}:${track.ID}`;
