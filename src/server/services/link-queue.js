import { isHttpUrl } from "../utilities/util.js";
import { logger } from "../utilities/logger.js";
import { matchToYouTube } from "./track-matcher.js";
import { fetchInfo, fetchPlaylist } from "./ytdlp.js";

const log = logger(`queue`);

export const MAX_PLAYLIST_SONGS = 100;
export const SPOTIFY_PLAYLIST_MESSAGE = `Spotify playlists and albums can't be read here. Paste a YouTube playlist instead.`;

const YOUTUBE_HOST = /^(www\.|m\.|music\.)?youtube\.com$/;
const AUTO_MIX = /^(RD|UU|LM|FL|WL)/;
const SPOTIFY_PATH = /^\/(?:intl-[a-z-]+\/)?(track|playlist|album)\/([A-Za-z0-9]+)/;

const parse = value => {
  try {
    return new URL(String(value).trim());
  } catch {
    return null;
  }
};

/**
 * What a pasted link is: `youtube-playlist` (with `listId`), `spotify-track`, `spotify-collection`
 * (playlist or album), `spotify-other`, `single` (anything else playable over http) or `invalid`.
 */
export const classifyUrl = value => {
  const url = parse(value);
  if (!url || !isHttpUrl(url.href)) return { kind: `invalid` };
  const host = url.hostname.toLowerCase();
  const listId = url.searchParams.get(`list`);
  if (YOUTUBE_HOST.test(host) && listId && !AUTO_MIX.test(listId)) return { kind: `youtube-playlist`, listId, url: url.href };
  if (host === `open.spotify.com`) {
    const [, type] = url.pathname.match(SPOTIFY_PATH) ?? [];
    if (type === `track`) return { kind: `spotify-track`, url: `https://open.spotify.com${url.pathname.replace(/^\/intl-[a-z-]+/, ``)}` };
    return { kind: type ? `spotify-collection` : `spotify-other`, url: url.href };
  }
  if (host === `spotify.link` || host.endsWith(`.spotify.com`)) return { kind: `spotify-other`, url: url.href };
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

const fetchText = async url => {
  const res = await fetch(url, { signal: AbortSignal.timeout(10000), headers: { "User-Agent": `Macrobeat/2.0` } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res;
};

// The page's og:description reads "Artist · Album · Song · Year"; it is best effort
const spotifyDetails = async url => {
  try {
    const html = await (await fetchText(url)).text();
    const description = html.match(/<meta property="og:description" content="([^"]*)"/)?.[1] ?? ``;
    const [artist, album] = description.split(` · `);
    return { artist: artist?.trim() || ``, album: album?.trim() || `` };
  } catch {
    return { artist: ``, album: `` };
  }
};

/** Resolves a Spotify track link through oEmbed and the YouTube matcher. Returns a track or null. */
export const spotifyTrack = async (url, { match = matchToYouTube, info = fetchInfo } = {}) => {
  const oembed = await (await fetchText(`https://open.spotify.com/oembed?url=${encodeURIComponent(url)}`)).json();
  const title = oembed.title?.trim();
  if (!title) return null;
  const { artist, album } = await spotifyDetails(url);
  const id = await match({ Artist: artist, Name: title, Length: 0 });
  if (!id) return null;
  const track = { ID: id, Type: `youtube`, Name: title, Artist: artist || `Unknown`, Album: album || `Unknown`, Image: oembed.thumbnail_url || `https://i.ytimg.com/vi/${id}/hqdefault.jpg`, Length: 0 };
  try {
    track.Length = Math.round((await info(`https://www.youtube.com/watch?v=${id}`)).duration || 0);
  } catch (err) {
    log.warn(`couldn't read the length of the matched video`, { err });
  }
  return track;
};

/**
 * Turns a pasted link into what to queue: `{ tracks, playlist? }` or `{ message, type }` to tell the person.
 * The fetchers are injectable for tests.
 */
export const linkToTracks = async (value, { playlistOf = fetchPlaylist, spotify = spotifyTrack } = {}) => {
  const link = classifyUrl(value);
  switch (link.kind) {
    case `youtube-playlist`: {
      const info = await playlistOf(`https://www.youtube.com/playlist?list=${link.listId}`, MAX_PLAYLIST_SONGS);
      const tracks = (info.entries ?? []).filter(isPlayable).slice(0, MAX_PLAYLIST_SONGS).map(playlistTrack);
      if (!tracks.length) return { message: `That playlist has no playable songs`, type: `error` };
      return { tracks, playlist: info.title || `the playlist` };
    }
    case `spotify-track`: {
      const track = await spotify(link.url);
      return track ? { tracks: [track] } : { message: `Couldn't find that Spotify song on YouTube`, type: `error` };
    }
    case `spotify-collection`:
      return { message: SPOTIFY_PLAYLIST_MESSAGE, type: `info` };
    case `spotify-other`:
      return { message: `Only Spotify song links work. Paste a YouTube playlist for lists of songs.`, type: `error` };
    case `single`:
      return { tracks: [urlTrack(link.url)] };
    default:
      return { message: `That doesn't look like a link`, type: `error` };
  }
};
