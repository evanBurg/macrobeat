import { db } from "./db.js";

const find = db.prepare(`SELECT json FROM metadata_cache WHERE key = ? AND expires_at > ?`);
const upsert = db.prepare(
  `INSERT INTO metadata_cache (key, json, expires_at) VALUES (?, ?, ?)
   ON CONFLICT (key) DO UPDATE SET json = excluded.json, expires_at = excluded.expires_at`
);
const findResolution = db.prepare(`SELECT youtube_id FROM track_resolutions WHERE track_key = ?`);
const upsertResolution = db.prepare(
  `INSERT INTO track_resolutions (track_key, youtube_id) VALUES (?, ?)
   ON CONFLICT (track_key) DO UPDATE SET youtube_id = excluded.youtube_id, resolved_at = unixepoch()`
);

const now = () => Math.floor(Date.now() / 1000);

// Keys are prefixed by provider, e.g. `deezer:search:midnight city`
export const get = key => {
  const row = find.get(key, now());
  return row ? JSON.parse(row.json) : null;
};

export const put = (key, value, ttlSeconds) => upsert.run(key, JSON.stringify(value), now() + ttlSeconds);

// Tracks are keyed `<type>:<id>`
export const getResolution = (type, id) => findResolution.get(`${type}:${id}`)?.youtube_id ?? null;

export const setResolution = (type, id, youtubeId) => upsertResolution.run(`${type}:${id}`, youtubeId);
