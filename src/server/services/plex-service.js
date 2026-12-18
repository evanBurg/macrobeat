import fs from "node:fs";
import path from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { PLEX_URL, PLEX_URLS, PLEX_TOKEN, QUERY_LIMIT, USER_AGENT } from "../utilities/config.js";
import { rankByMatch } from "./song-match.js";
import { pickAlbum } from "./album-match.js";
import { logger } from "../utilities/logger.js";

const log = logger(`plex`);

const SEARCH_TIMEOUT_MS = 8000;
const DOWNLOAD_TIMEOUT_MS = 10 * 60 * 1000;
const ART_PATH = /^\/library\/metadata\/\d+\/(thumb|art)\/\d+$/;
const PART_KEY = /^\/library\/parts\/\d+\/\d+\/[^/?#\\]+$/;

export const enabled = () => Boolean(PLEX_URL && PLEX_TOKEN);

export const isArtPath = value => typeof value === `string` && ART_PATH.test(value);

// Track IDs come from phones, so only real audio file paths ever get fetched with the token
export const isPartKey = value => typeof value === `string` && PART_KEY.test(value) && !value.includes(`..`);

export const toResult = item => {
  const partKey = item?.Media?.[0]?.Part?.[0]?.key;
  if (!isPartKey(partKey)) return null;
  const art = item.thumb || item.parentThumb || item.grandparentThumb;
  return {
    id: partKey,
    title: item.title,
    artist: item.originalTitle || item.grandparentTitle || `Unknown`,
    album: item.parentTitle,
    image: art ? `/api/plex/art?path=${encodeURIComponent(art)}` : null,
    lengthS: Math.round((item.duration || 0) / 1000),
    source: `plex`
  };
};

// The address that answered last goes first, so one dead address costs a single failed try
export const orderBases = (bases, preferred) => (bases.includes(preferred) ? [preferred, ...bases.filter(b => b !== preferred)] : bases);

let preferredBase = PLEX_URL;

// Errors from fetch can carry the request URL, so only a fixed message leaves this module
const request = async (route, { timeout, accept = `*/*`, what }) => {
  const started = Date.now();
  const where = route.split(`?`)[0];
  let res;
  let reason = null;
  for (const [index, base] of orderBases(PLEX_URLS, preferredBase).entries()) {
    try {
      res = await fetch(`${base}${route}`, {
        headers: { Accept: accept, "X-Plex-Token": PLEX_TOKEN, "User-Agent": USER_AGENT },
        signal: AbortSignal.timeout(timeout)
      });
      if (base !== preferredBase) log.info(`switched plex address`, { to: index + 1, of: PLEX_URLS.length });
      preferredBase = base;
      break;
    } catch (err) {
      reason = err.cause?.code || err.name;
    }
  }
  if (!res) {
    log.warn(`couldn't reach plex`, { what, path: where, ms: Date.now() - started, tried: PLEX_URLS.length, reason });
    throw new Error(`Couldn't reach Plex for ${what}`);
  }
  if (res.status !== 200) {
    res.body?.cancel().catch(() => {});
    if (res.status !== 404) log.warn(`plex error`, { what, path: where, status: res.status, ms: Date.now() - started });
    throw new Error(`Plex said ${res.status} for ${what}`);
  }
  log.debug(`request`, { what, route, ms: Date.now() - started });
  return res;
};

const EXPANDED_ALBUMS = 2;
const ARTIST_TRACKS = 100;

// Every song once, in the order found
export const mergeTracks = (direct, fromAlbums, limit) => {
  const seen = new Set();
  return [...direct, ...fromAlbums.flat()].filter(track => !seen.has(track.id) && seen.add(track.id)).slice(0, limit);
};

const keysOf = (hubs, type, count) =>
  (hubs.find(hub => hub.type === type)?.Metadata || [])
    .map(item => String(item.ratingKey))
    .filter(key => /^\d+$/.test(key))
    .slice(0, count);

const artistTracks = async key => {
  const res = await request(`/library/metadata/${key}/allLeaves?X-Plex-Container-Start=0&X-Plex-Container-Size=${ARTIST_TRACKS}`, { timeout: SEARCH_TIMEOUT_MS, accept: `application/json`, what: `an artist` });
  return ((await res.json())?.MediaContainer?.Metadata || []).map(toResult).filter(Boolean);
};

// Plex only matches songs by their own title, so songs from the matching artist and albums join in, ranked on title, artist and album
export const search = async (query, limit = QUERY_LIMIT) => {
  const res = await request(`/hubs/search?query=${encodeURIComponent(query)}&limit=${limit}`, { timeout: SEARCH_TIMEOUT_MS, accept: `application/json`, what: `a search` });
  const hubs = (await res.json())?.MediaContainer?.Hub || [];
  const direct = (hubs.find(hub => hub.type === `track`)?.Metadata || []).map(toResult).filter(Boolean);
  const fromArtists = keysOf(hubs, `artist`, 1).map(key => artistTracks(key).catch(() => []));
  const fromAlbums = keysOf(hubs, `album`, EXPANDED_ALBUMS).map(key => albumById(key).then(album => album?.tracks ?? [], () => []));
  const found = await Promise.all([...fromAlbums, ...fromArtists]);
  return rankByMatch(query, mergeTracks(direct, found, Infinity)).slice(0, limit);
};

export const download = async (partKey, dir, key) => {
  if (!isPartKey(partKey)) throw new Error(`That isn't a Plex song`);
  const res = await request(partKey, { timeout: DOWNLOAD_TIMEOUT_MS, what: `a song` });
  const ext = path.extname(partKey).slice(1).replace(/[^a-z0-9]/gi, ``) || `audio`;
  const file = path.join(dir, `${key}.${ext}`);
  const temp = `${file}.part`;
  fs.mkdirSync(dir, { recursive: true });
  try {
    await pipeline(Readable.fromWeb(res.body), fs.createWriteStream(temp));
    fs.renameSync(temp, file);
  } catch (err) {
    fs.rmSync(temp, { force: true });
    log.warn(`song download stopped`, { part: partKey, reason: err.code || err.name });
    throw new Error(`Plex stopped sending a song`);
  }
  log.info(`song downloaded`, { part: partKey, mb: (fs.statSync(file).size / 1024 / 1024).toFixed(1) });
  return file;
};

export const fetchArt = artPath => request(artPath, { timeout: SEARCH_TIMEOUT_MS, what: `artwork` });

const artUrl = art => (art ? `/api/plex/art?path=${encodeURIComponent(art)}` : null);

export const toAlbumCard = item => ({
  id: String(item.ratingKey),
  title: item.title ?? ``,
  artist: item.parentTitle ?? ``,
  image: isArtPath(item.thumb) ? artUrl(item.thumb) : null,
  year: Number.isInteger(item.year) ? item.year : null,
  count: Number.isInteger(item.leafCount) ? item.leafCount : null,
  source: `plex`
});

export const searchAlbums = async (query, limit = 12) => {
  const q = query.trim();
  if (!q) return [];
  const res = await request(`/hubs/search?query=${encodeURIComponent(q)}&limit=${limit}`, { timeout: SEARCH_TIMEOUT_MS, accept: `application/json`, what: `a search` });
  const hubs = (await res.json())?.MediaContainer?.Hub || [];
  const albums = hubs.find(hub => hub.type === `album`)?.Metadata || [];
  return albums.filter(item => /^\d+$/.test(String(item.ratingKey))).slice(0, limit).map(toAlbumCard);
};

const order = value => (Number.isInteger(value) ? value : Infinity);
const byDiscAndTrack = (a, b) => order(a.parentIndex) - order(b.parentIndex) || order(a.index) - order(b.index);

// Every track gets the album's own title so a client grouping by album name keeps them together
export const toAlbumDetail = (id, container) => {
  const items = container?.Metadata || [];
  const first = items[0] ?? {};
  const title = first.parentTitle || container?.title2 || ``;
  const art = container?.thumb || first.parentThumb;
  const tracks = [...items].sort(byDiscAndTrack).map(toResult).filter(Boolean).map(track => ({ ...track, album: title }));
  return {
    id: String(id),
    title,
    artist: first.grandparentTitle || container?.title1 || ``,
    image: isArtPath(art) ? artUrl(art) : null,
    tracks
  };
};

/** One Plex album with its tracks in album order (null when Plex has no tracks under that key). */
export const albumById = async id => {
  const route = `/library/metadata/${id}/children`;
  let res;
  try {
    res = await request(route, { timeout: SEARCH_TIMEOUT_MS, accept: `application/json`, what: `an album` });
  } catch (err) {
    if (err.message.startsWith(`Plex said 404`)) return null;
    throw err;
  }
  const album = toAlbumDetail(id, (await res.json())?.MediaContainer);
  return album.tracks.length ? album : null;
};

// The full tracklist of a library album, found by its title and artist
export const albumTracks = async ({ artist, album }) => {
  const match = pickAlbum(await searchAlbums(album), { artist, album });
  return match ? ((await albumById(match.id))?.tracks ?? []) : [];
};
