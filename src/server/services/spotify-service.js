import { SpotifyCache, ArtistImage } from "../models/index.js";
import { QUERY_LIMIT } from "../utilities/config.js";
import { log } from "../utilities/util.js";

const TOKEN_URL = `https://accounts.spotify.com/api/token`;
const SEARCH_URL = `https://api.spotify.com/v1/search`;

let token = null;
let tokenExpiry = 0;
let tokenPromise = null;

// Catalog only (client credentials). Enabled when both app credentials are set.
const isLoggedIn = () => {
  const { SPOTIFY_CLIENT_ID: id, SPOTIFY_CLIENT_SECRET: secret } = process.env;
  return !!id && !!secret && !id.startsWith(`{`);
};

const getToken = async () => {
  if (token && Date.now() < tokenExpiry - 60000) return token;
  tokenPromise ??= (async () => {
    const { SPOTIFY_CLIENT_ID: id, SPOTIFY_CLIENT_SECRET: secret } = process.env;
    const res = await fetch(TOKEN_URL, {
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

const request = async (type, query) => {
  const url = `${SEARCH_URL}?${new URLSearchParams({ q: query, type, limit: String(QUERY_LIMIT) })}`;
  const res = await fetch(url, { headers: { Authorization: `Bearer ${await getToken()}` } });
  if (!res.ok) throw new Error(`Spotify search failed: ${res.status}`);
  return res.json();
};

const search = async searchQuery => {
  const key = `search:${searchQuery.toLowerCase()}`;
  let body = SpotifyCache.get(key);
  if (!body) {
    body = await request(`track`, searchQuery);
    SpotifyCache.put(key, body, 24 * 3600);
  }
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
    let body = SpotifyCache.get(key);
    if (!body) {
      body = await request(`artist`, artist);
      SpotifyCache.put(key, body, 30 * 24 * 3600);
    }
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
