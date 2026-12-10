import { db } from "./db.js";

const find = db.prepare(`SELECT json FROM spotify_cache WHERE key = ? AND expires_at > ?`);
const upsert = db.prepare(
  `INSERT INTO spotify_cache (key, json, expires_at) VALUES (?, ?, ?)
   ON CONFLICT (key) DO UPDATE SET json = excluded.json, expires_at = excluded.expires_at`
);
const findResolution = db.prepare(`SELECT youtube_id FROM track_resolutions WHERE spotify_id = ?`);
const upsertResolution = db.prepare(
  `INSERT INTO track_resolutions (spotify_id, youtube_id) VALUES (?, ?)
   ON CONFLICT (spotify_id) DO UPDATE SET youtube_id = excluded.youtube_id, resolved_at = unixepoch()`
);

const now = () => Math.floor(Date.now() / 1000);

export const get = key => {
  const row = find.get(key, now());
  return row ? JSON.parse(row.json) : null;
};

export const put = (key, value, ttlSeconds) => upsert.run(key, JSON.stringify(value), now() + ttlSeconds);

export const getResolution = spotifyId => findResolution.get(spotifyId)?.youtube_id ?? null;

export const setResolution = (spotifyId, youtubeId) => upsertResolution.run(spotifyId, youtubeId);
