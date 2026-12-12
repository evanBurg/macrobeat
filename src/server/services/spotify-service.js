import { MetadataCache, ArtistImage } from "../models/index.js";
import { QUERY_LIMIT, SEARCH_TTL, LOOKUP_TTL, MISS_TTL } from "../utilities/config.js";
import { CooldownError, createRequestGate } from "../utilities/request-gate.js";
import { log } from "../utilities/util.js";

const TOKEN_URL = `https://accounts.spotify.com/api/token`;
const SEARCH_URL = `https://api.spotify.com/v1/search`;
const MIN_QUERY_LENGTH = 3;
const PREMIUM_COOLDOWN_S = 3600;
const RETRY_PROBE_S = 300;
const CHECKING = `Checking whether Spotify works.`;
const NOT_CONFIGURED = `Not set up. The host can add SPOTIFY_CLIENT_ID and SPOTIFY_CLIENT_SECRET in .env.`;

export const SpotifyCooldownError = CooldownError;

const gate = createRequestGate({ name: `spotify`, concurrency: 2 });

let token = null;
let tokenExpiry = 0;
let tokenPromise = null;
// Spotify only counts as on once a call has worked, so a lapsed cooldown never shows a source that fails
let working = false;
let lastProblem = null;
let probeTimer = null;

// Catalog only (client credentials). Enabled when both app credentials are set.
const isLoggedIn = () => {
  const { SPOTIFY_CLIENT_ID: id, SPOTIFY_CLIENT_SECRET: secret } = process.env;
  return !!id && !!secret && !id.startsWith(`{`);
};

/** `{ on, reason }` for the client. Off while the app is configured wrongly (e.g. owner has no premium). */
const status = () => {
  if (!isLoggedIn()) return { on: false, reason: NOT_CONFIGURED };
  const { reason } = gate.status();
  if (reason) return { on: false, reason };
  return working ? { on: true } : { on: false, reason: lastProblem ?? CHECKING };
};

const getToken = async () => {
  if (token && Date.now() < tokenExpiry - 60000) return token;
  tokenPromise ??= (async () => {
    const { SPOTIFY_CLIENT_ID: id, SPOTIFY_CLIENT_SECRET: secret } = process.env;
    const res = await gate.fetch(TOKEN_URL, {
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

// The app's owner needs premium: every call fails the same way, so stop calling for a while
const checkPremium = async res => {
  const text = await res.text();
  if (!/premium/i.test(text)) throw new Error(`Spotify search failed: 403`);
  let reason = text;
  try {
    reason = JSON.parse(text).error?.message ?? text;
  } catch {
    // not JSON, keep the text
  }
  working = false;
  lastProblem = reason;
  gate.cooldown(PREMIUM_COOLDOWN_S, reason);
  scheduleProbe(PREMIUM_COOLDOWN_S + 5);
  log(`spotify is off for ${PREMIUM_COOLDOWN_S / 3600}h: ${reason}`);
  gate.check();
};

const apiGet = async (url, retried = false) => {
  const res = await gate.fetch(url, { headers: { Authorization: `Bearer ${await getToken()}` } });
  if (res.status === 401 && !retried) {
    token = null;
    return apiGet(url, true);
  }
  if (res.status === 403) await checkPremium(res);
  if (!res.ok) throw new Error(`Spotify search failed: ${res.status}`);
  working = true;
  lastProblem = null;
  return res.json();
};

// Spotify caps search pages at 50
const request = (type, query, limit = QUERY_LIMIT) => {
  gate.check();
  return apiGet(`${SEARCH_URL}?${new URLSearchParams({ q: query, type, limit: String(Math.min(limit, 50)) })}`);
};

const cached = async (key, type, query, ttl, limit) => {
  let body = MetadataCache.get(key);
  if (!body) {
    body = await request(type, query, limit);
    MetadataCache.put(key, body, ttl(body));
  }
  return body;
};

const search = async (searchQuery, limit = QUERY_LIMIT) => {
  const query = searchQuery.trim();
  if (query.length < MIN_QUERY_LENGTH) return [];
  const key = `spotify:search:${limit}:${query.toLowerCase()}`;
  const body = await gate.dedupe(key, () => cached(key, `track`, query, () => SEARCH_TTL, limit));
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
    const key = `spotify:artist:${artist.toLowerCase()}`;
    const body = await gate.dedupe(key, () =>
      cached(key, `artist`, artist, found => (found.artists?.items?.[0] ? LOOKUP_TTL : MISS_TTL))
    );
    const match = body.artists?.items?.[0];
    const image = match?.images?.[0]?.url;
    if (!image) return false;
    ArtistImage.setImage(artist, match.id, image);
    return image;
  } catch (e) {
    if (!(e instanceof CooldownError)) log(`spotify artist image lookup failed:`, e.message);
    return false;
  }
};

// A real call (never the cache) at startup, and again after a failure, decides whether Spotify shows up
const probe = async () => {
  if (!isLoggedIn()) return;
  try {
    await request(`track`, `spotify`, 1);
  } catch {
    if (!working) scheduleProbe(lastProblem ? PREMIUM_COOLDOWN_S + 5 : RETRY_PROBE_S);
  }
};

const scheduleProbe = seconds => {
  clearTimeout(probeTimer);
  probeTimer = setTimeout(probe, seconds * 1000);
  probeTimer.unref?.();
};

export { search, isLoggedIn, status, probe, attemptFindArtistImage };
