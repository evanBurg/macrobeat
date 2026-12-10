import { SpotifyCache, ArtistImage } from "../models/index.js";
import { QUERY_LIMIT } from "../utilities/config.js";
import { log } from "../utilities/util.js";

const TOKEN_URL = `https://accounts.spotify.com/api/token`;
const SEARCH_URL = `https://api.spotify.com/v1/search`;
const MAX_CONCURRENT = 2;
const MIN_QUERY_LENGTH = 3;
const SEARCH_TTL = 24 * 3600;
const ARTIST_TTL = 30 * 24 * 3600;
const ARTIST_MISS_TTL = 24 * 3600;

export class SpotifyCooldownError extends Error {
  constructor(seconds) {
    super(`Spotify is rate limited, retrying in ${seconds}s`);
    this.name = `SpotifyCooldownError`;
  }
}

let token = null;
let tokenExpiry = 0;
let tokenPromise = null;
let cooldownUntil = 0;
let active = 0;
let apiCalls = 0;
const waiting = [];
const inflight = new Map();

// Catalog only (client credentials). Enabled when both app credentials are set.
const isLoggedIn = () => {
  const { SPOTIFY_CLIENT_ID: id, SPOTIFY_CLIENT_SECRET: secret } = process.env;
  return !!id && !!secret && !id.startsWith(`{`);
};

const countedFetch = (url, options) => {
  apiCalls += 1;
  log(`spotify api calls: ${apiCalls}`);
  return fetch(url, options);
};

const checkCooldown = () => {
  const left = Math.ceil((cooldownUntil - Date.now()) / 1000);
  if (left > 0) throw new SpotifyCooldownError(left);
};

const getToken = async () => {
  if (token && Date.now() < tokenExpiry - 60000) return token;
  tokenPromise ??= (async () => {
    const { SPOTIFY_CLIENT_ID: id, SPOTIFY_CLIENT_SECRET: secret } = process.env;
    const res = await countedFetch(TOKEN_URL, {
      method: `POST`,
      headers: {
        Authorization: `Basic ${Buffer.from(`${id}:${secret}`).toString(`base64`)}`,
        "Content-Type": `application/x-www-form-urlencoded`
      },
      body: new URLSearchParams({ grant_type: `client_credentials` })
    });
    if (!res.ok) throw new Error(`Spotify token request failed: ${res.status}`);
    const body = await res.json();
    token = body.access_token;
    tokenExpiry = Date.now() + body.expires_in * 1000;
    return token;
  })().finally(() => (tokenPromise = null));
  return tokenPromise;
};

const acquire = () => {
  if (active < MAX_CONCURRENT) {
    active += 1;
    return Promise.resolve();
  }
  return new Promise(resolve => waiting.push(resolve));
};

const release = () => {
  const next = waiting.shift();
  if (next) next();
  else active -= 1;
};

const apiGet = async (url, retried = false) => {
  const res = await countedFetch(url, { headers: { Authorization: `Bearer ${await getToken()}` } });
  if (res.status === 401 && !retried) {
    token = null;
    return apiGet(url, true);
  }
  if (res.status === 429) {
    const seconds = Math.max(parseInt(res.headers.get(`Retry-After`), 10) || 1, 1);
    cooldownUntil = Date.now() + seconds * 1000;
    log(`spotify rate limited, pausing for ${seconds}s`);
    throw new SpotifyCooldownError(seconds);
  }
  if (!res.ok) throw new Error(`Spotify search failed: ${res.status}`);
  return res.json();
};

const request = async (type, query) => {
  checkCooldown();
  await acquire();
  try {
    checkCooldown();
    return await apiGet(`${SEARCH_URL}?${new URLSearchParams({ q: query, type, limit: String(QUERY_LIMIT) })}`);
  } finally {
    release();
  }
};

// Identical lookups that are already running share one promise
const dedupe = (key, fn) => {
  if (!inflight.has(key)) inflight.set(key, fn().finally(() => inflight.delete(key)));
  return inflight.get(key);
};

const cached = async (key, type, query, ttl) => {
  let body = SpotifyCache.get(key);
  if (!body) {
    body = await request(type, query);
    SpotifyCache.put(key, body, ttl(body));
  }
  return body;
};

const search = async searchQuery => {
  const query = searchQuery.trim();
  if (query.length < MIN_QUERY_LENGTH) return [];
  const key = `search:${query.toLowerCase()}`;
  const body = await dedupe(key, () => cached(key, `track`, query, () => SEARCH_TTL));
  return formatResults(body);
};

const formatResults = res =>
  (res.tracks?.items ?? []).map(track => ({
    id: track.id,
    title: track.name,
    artist: track.artists[0]?.name,
    album: track.album.name,
    image: track.album.images[0]?.url,
    lengthS: Math.round(track.duration_ms / 1000),
    source: `spotify`
  }));

const attemptFindArtistImage = async artist => {
  const known = ArtistImage.getImage(artist);
  if (known) return known;
  if (!isLoggedIn()) return false;
  try {
    const key = `artist:${artist.toLowerCase()}`;
    const body = await dedupe(key, () =>
      cached(key, `artist`, artist, found => (found.artists?.items?.[0] ? ARTIST_TTL : ARTIST_MISS_TTL))
    );
    const match = body.artists?.items?.[0];
    const image = match?.images?.[0]?.url;
    if (!image) return false;
    ArtistImage.setImage(artist, match.id, image);
    return image;
  } catch (e) {
    log(`spotify artist image lookup failed:`, e.message);
    return false;
  }
};

export { search, isLoggedIn, attemptFindArtistImage };
