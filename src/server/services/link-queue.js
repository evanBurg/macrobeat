import { isHttpUrl } from "../utilities/util.js";
import { fetchPlaylist } from "./ytdlp.js";

export const MAX_PLAYLIST_SONGS = 100;

const YOUTUBE_HOST = /^(www\.|m\.|music\.)?youtube\.com$/;
const AUTO_MIX = /^(RD|UU|LM|FL|WL)/;
const SPOTIFY_HOST = /(^|\.)spotify\.(com|link)$/;
export const SPOTIFY_MESSAGE = `Spotify links don't work here. Search for the song instead`;

const parse = value => {
  try {
    return new URL(String(value).trim());
  } catch {
    return null;
  }
};

/**
 * What a pasted link is: `youtube-playlist` (with `listId`), `spotify` (not supported), `single` (anything else
 * playable over http) or `invalid`.
 */
export const classifyUrl = value => {
  const url = parse(value);
  if (!url || !isHttpUrl(url.href)) return { kind: `invalid` };
  const host = url.hostname.toLowerCase();
  const listId = url.searchParams.get(`list`);
  if (YOUTUBE_HOST.test(host) && listId && !AUTO_MIX.test(listId)) return { kind: `youtube-playlist`, listId, url: url.href };
  if (SPOTIFY_HOST.test(host)) return { kind: `spotify`, url: url.href };
  return { kind: `single`, url: url.href };
};

/** Same shape the client builds for a pasted URL; the server fills in the real details afterwards. */
export const urlTrack = url => ({
  ID: url,
  Type: `url`,
  Name: url,
  Artist: `Unknown`,
  Album: `Unknown`,
  Image: `/img/music_placeholder.png`,
  Length: 0
});

const playlistTrack = entry => ({
  ID: entry.id,
  Type: `youtube`,
  Name: entry.title,
  Artist: String(entry.channel || entry.uploader || `Unknown`).replace(/ - Topic$/, ``),
  Album: `Unknown`,
  Image: `https://i.ytimg.com/vi/${entry.id}/hqdefault.jpg`,
  Length: Math.round(entry.duration || 0)
});

const isPlayable = entry => entry?.id && entry.title && !/^\[(private|deleted) video\]$/i.test(entry.title);

/**
 * Turns a pasted link into what to queue: `{ tracks, playlist? }` or `{ message, type }` to tell the person.
 * The fetchers are injectable for tests.
 */
export const linkToTracks = async (value, { playlistOf = fetchPlaylist } = {}) => {
  const link = classifyUrl(value);
  switch (link.kind) {
    case `youtube-playlist`: {
      const info = await playlistOf(`https://www.youtube.com/playlist?list=${link.listId}`, MAX_PLAYLIST_SONGS);
      const tracks = (info.entries ?? []).filter(isPlayable).slice(0, MAX_PLAYLIST_SONGS).map(playlistTrack);
      if (!tracks.length) return { message: `That playlist has no playable songs`, type: `error` };
      return { tracks, playlist: info.title || `the playlist` };
    }
    case `spotify`:
      return { message: SPOTIFY_MESSAGE, type: `error` };
    case `single`:
      return { tracks: [urlTrack(link.url)] };
    default:
      return { message: `That doesn't look like a link`, type: `error` };
  }
};
