import { MetadataCache } from "../models/index.js";
import { QUERY_LIMIT, SEARCH_TTL, LOOKUP_TTL, MISS_TTL } from "../utilities/config.js";
import { createRequestGate } from "../utilities/request-gate.js";
import { diceCoefficient } from "../utilities/util.js";
import { pickAlbum } from "./album-match.js";

const API_URL = `https://api.deezer.com`;
const QUOTA_ERROR = 4;
const NO_DATA_ERROR = 800;
const QUOTA_COOLDOWN_S = 5;
const ARTIST_MATCH = 0.8;
const NOT_ORIGINAL = /\b(remix(es)?|ep|single|live|deluxe|compilation|greatest hits)\b/i;

// About 50 requests per 5 s
const gate = createRequestGate({ name: `deezer`, concurrency: 4, minIntervalMs: 100 });

const get = async (path, params) => {
  const body = await gate.json(`${API_URL}${path}?${new URLSearchParams(params)}`);
  if (body.error) {
    if (body.error.code === QUOTA_ERROR) gate.cooldown(QUOTA_COOLDOWN_S);
    throw Object.assign(new Error(`Deezer request failed: ${body.error.message ?? body.error.code}`), { code: body.error.code });
  }
  return body;
};

const cached = async (key, ttl, fetchBody) => {
  let body = MetadataCache.get(key);
  if (!body) {
    body = await fetchBody();
    MetadataCache.put(key, body, ttl(body));
  }
  return body;
};

const slim = track => ({
  id: String(track.id),
  title: track.title,
  artist: track.artist?.name,
  album: track.album?.title,
  image: track.album?.cover_xl,
  lengthS: track.duration || 0,
  rank: track.rank || 0,
  isrc: track.isrc,
  artistImage: track.artist?.picture_xl
});

const normal = text => String(text).toLowerCase().replace(/\s+/g, ` `).trim();

// Album versions (remix EPs, live albums, compilations...) lose to the original release
const penalty = track => (NOT_ORIGINAL.test(track.album ?? ``) && !NOT_ORIGINAL.test(track.title) ? 1 : 0);

/**
 * One entry per artist and title: the original release first, then the higher Deezer rank.
 * Entries stay in Deezer's relevance order, with re-releases sunk below the originals.
 */
export const rankOriginals = tracks => {
  const groups = new Map();
  tracks.forEach((track, index) => {
    const key = `${normal(track.artist)}|${normal(track.title)}`;
    const entry = { track, index, penalty: penalty(track) };
    const best = groups.get(key);
    if (!best) return groups.set(key, entry);
    const better = entry.penalty - best.penalty || best.track.rank - entry.track.rank;
    groups.set(key, { ...(better < 0 ? entry : best), index: best.index });
  });
  return [...groups.values()].sort((a, b) => a.penalty - b.penalty || a.index - b.index).map(entry => entry.track);
};

// Deezer takes up to 100 per page; twice the wanted count leaves room for the duplicates rankOriginals folds away
const searchTracks = async (query, count = QUERY_LIMIT * 2) => {
  const key = `deezer:search:${count}:${query.toLowerCase()}`;
  const body = await gate.dedupe(key, () =>
    cached(key, () => SEARCH_TTL, async () => {
      const found = await get(`/search/track`, { q: query, limit: String(Math.min(count, 100)) });
      return { tracks: (found.data ?? []).map(slim) };
    })
  );
  return rankOriginals(body.tracks);
};

const format = ({ id, title, artist, album, image, lengthS, rank }) => ({ id, title, artist, album, image, lengthS, rank, source: `deezer` });

export const search = async (searchQuery, limit = QUERY_LIMIT) => {
  const query = searchQuery.trim();
  if (!query) return [];
  return (await searchTracks(query, limit * 2)).slice(0, limit).map(format);
};

/** Closest catalog entries for a known artist and title (lookups, not user searches). */
export const findTracks = async ({ artist, title }) => {
  const exact = await searchTracks(`artist:"${artist}" track:"${title}"`);
  return exact.length ? exact : searchTracks(`${artist} ${title}`);
};

export const findArtistImage = async name => {
  const key = `deezer:artist:${normal(name)}`;
  const body = await gate.dedupe(key, () =>
    cached(
      key,
      found => (found.image ? LOOKUP_TTL : MISS_TTL),
      async () => {
        const found = await get(`/search/artist`, { q: name, limit: `3` });
        const match = (found.data ?? []).find(
          artist => artist.picture_xl && !artist.picture_xl.includes(`/artist//`) && diceCoefficient(artist.name, name) >= ARTIST_MATCH
        );
        return { image: match?.picture_xl ?? null };
      }
    )
  );
  return body.image ?? false;
};

const slimAlbum = album => ({ id: String(album.id), title: album.title, artist: album.artist?.name });

const albumDetail = full => ({
  id: String(full.id),
  title: full.title,
  artist: full.artist?.name ?? ``,
  image: full.cover_xl ?? null,
  tracks: (full.tracks?.data ?? []).map(track =>
    slim({ ...track, album: { title: full.title, cover_xl: full.cover_xl }, artist: track.artist ?? full.artist })
  )
});

const findAlbum = async ({ artist, album }) => {
  const search = async q => {
    const found = await get(`/search/album`, { q, limit: `10` });
    return (found.data ?? []).map(slimAlbum);
  };
  const wanted = { artist, album };
  return pickAlbum(await search(`artist:"${artist}" album:"${album}"`), wanted) ?? pickAlbum(await search(`${artist} ${album}`), wanted);
};

/** Every track on the best matching Deezer album, in track order, shaped like search results (empty when there is no match). */
export const albumTracks = async ({ artist, album }) => {
  const key = `deezer:album:${normal(artist)}|${normal(album)}`;
  const body = await gate.dedupe(key, () =>
    cached(
      key,
      found => (found.tracks.length ? LOOKUP_TTL : MISS_TTL),
      async () => {
        const match = await findAlbum({ artist, album });
        if (!match) return { tracks: [] };
        const { tracks } = albumDetail(await get(`/album/${match.id}`, {}));
        return { tracks };
      }
    )
  );
  return body.tracks.map(format);
};

const yearOf = date => (/^\d{4}/.test(date ?? ``) ? Number(date.slice(0, 4)) : null);

export const toAlbumCard = album => ({
  id: String(album.id),
  title: album.title,
  artist: album.artist?.name ?? ``,
  image: album.cover_xl ?? null,
  year: yearOf(album.release_date),
  count: Number.isFinite(album.nb_tracks) ? album.nb_tracks : null,
  source: `deezer`
});

export const searchAlbums = async (query, limit = 12) => {
  const q = query.trim();
  if (!q) return [];
  const found = await get(`/search/album`, { q, limit: String(limit) });
  return (found.data ?? []).map(toAlbumCard);
};

/** One album with its tracks, every track carrying the album's own title (null when Deezer has no such album). */
export const albumById = async id => {
  let full;
  try {
    full = await get(`/album/${id}`, {});
  } catch (err) {
    if (err.code === NO_DATA_ERROR) return null;
    throw err;
  }
  const { tracks, ...album } = albumDetail(full);
  return { ...album, tracks: tracks.map(format) };
};
