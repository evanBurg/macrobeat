import { MetadataCache } from "../models/index.js";
import { createRequestGate } from "../utilities/request-gate.js";
import { LOOKUP_TTL, MISS_TTL } from "../utilities/config.js";
import { logger } from "../utilities/logger.js";

const log = logger(`search`);

const BASE = `https://lrclib.net/api`;
const MAX_SECONDS_OFF = 3;

const gate = createRequestGate({ name: `lrclib`, concurrency: 2, minIntervalMs: 100 });

const STAMP = /\[(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?\]/g;

const toMs = (min, sec, frac = ``) => Number(min) * 60000 + Number(sec) * 1000 + Math.round(Number(`0.${frac || 0}`) * 1000);

/** LRC text to `[{ timeMs, line }]`, sorted. Lines may carry several timestamps; `[ar:..]` style tags are ignored. */
export const parseLrc = text =>
  String(text ?? ``)
    .split(/\r?\n/)
    .flatMap(raw => {
      const stamps = [...raw.matchAll(STAMP)];
      if (!stamps.length) return [];
      const line = raw.replace(STAMP, ``).trim();
      return stamps.map(([, min, sec, frac]) => ({ timeMs: toMs(min, sec, frac), line }));
    })
    .sort((a, b) => a.timeMs - b.timeMs);

const toLyrics = record => {
  const synced = record?.syncedLyrics ? parseLrc(record.syncedLyrics) : [];
  return { synced: synced.length ? synced : null, plain: record?.plainLyrics?.trim() || null, source: `lrclib` };
};

const hasLyrics = record => !!(record?.syncedLyrics || record?.plainLyrics) && !record.instrumental;

/** Best search hit: lyrics present, duration within a few seconds when known, synced first, then closest length. */
export const pickBest = (records, durationS) => {
  const diff = record => (durationS && record.duration ? Math.abs(record.duration - durationS) : 0);
  return (Array.isArray(records) ? records : [])
    .filter(record => hasLyrics(record) && diff(record) <= MAX_SECONDS_OFF)
    .sort((a, b) => !!b.syncedLyrics - !!a.syncedLyrics || diff(a) - diff(b))[0] ?? null;
};

const getJson = async url => {
  const res = await gate.fetch(url);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`lrclib request failed: ${res.status}`);
  return res.json();
};

const cacheKey = ({ artist, title, durationS }) => `lrclib:${String(artist).toLowerCase()}|${String(title).toLowerCase()}|${Math.round(durationS || 0)}`;

const lookup = async ({ artist, title, album, durationS }) => {
  if (artist) {
    const exact = new URLSearchParams({ artist_name: artist, track_name: title });
    if (album && album !== `Unknown`) exact.set(`album_name`, album);
    if (durationS) exact.set(`duration`, String(Math.round(durationS)));
    const hit = await getJson(`${BASE}/get?${exact}`);
    if (hasLyrics(hit)) return hit;
  }
  return pickBest(await getJson(`${BASE}/search?${new URLSearchParams({ q: `${artist} ${title}`.trim() })}`), durationS);
};

/**
 * Lyrics for `{ artist, title, album, durationS }`, cached 30 days (misses one day).
 * Returns `{ synced, plain, source }`; both are null when LRCLIB has nothing. Throws when LRCLIB can't be reached.
 */
export const findLyrics = async wanted => {
  const key = cacheKey(wanted);
  const cached = MetadataCache.get(key);
  if (cached) return cached;
  return gate.dedupe(key, async () => {
    const record = await lookup(wanted);
    const lyrics = toLyrics(record);
    MetadataCache.put(key, lyrics, record ? LOOKUP_TTL : MISS_TTL);
    return lyrics;
  });
};

export const wantedFromTrack = track => ({
  artist: track.Artist && track.Artist !== `Unknown` ? track.Artist : ``,
  title: track.Name,
  album: track.Album,
  durationS: track.Length || 0
});

export const lyricsForTrack = track => {
  const wanted = wantedFromTrack(track);
  return wanted.title ? findLyrics(wanted) : Promise.resolve({ synced: null, plain: null, source: `lrclib` });
};

/** Warm the cache for a track; failures are only logged. */
export const prefetch = track => lyricsForTrack(track).catch(err => log.debug(`lyrics prefetch failed`, { err }));
