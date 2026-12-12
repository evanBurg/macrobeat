import { db } from "./db.js";

const insert = db.prepare(
  `INSERT INTO play_history (queue_id, track_key, track_json, added_by, started_at, played_ms, duration_ms, completed, skipped)
   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
);
const page = db.prepare(
  `SELECT id, track_json, added_by, started_at, played_ms, duration_ms, completed, skipped FROM play_history
   WHERE started_at < ? ORDER BY started_at DESC, id DESC LIMIT ?`
);
const recentlyPlayed = db.prepare(
  `SELECT track_json, MAX(started_at) AS last FROM play_history GROUP BY track_key ORDER BY last DESC, MAX(id) DESC LIMIT ?`
);
// A play counts towards the charts when it finished or got past 30 s
const keysSince = db.prepare(`SELECT DISTINCT track_key FROM play_history WHERE started_at >= ?`);
const mostPlayed = db.prepare(
  `SELECT track_json, COUNT(*) AS plays, MAX(started_at) AS last FROM play_history
   WHERE completed = 1 OR played_ms >= 30000 GROUP BY track_key ORDER BY plays DESC, last DESC LIMIT ?`
);
const topArtists = db.prepare(
  `SELECT json_extract(track_json, '$.Artist') AS name, COUNT(*) AS plays, MAX(started_at) AS last FROM play_history
   WHERE (completed = 1 OR played_ms >= 30000) AND name IS NOT NULL AND name NOT IN ('', 'Unknown')
   GROUP BY name ORDER BY plays DESC, last DESC LIMIT ?`
);
const topContributors = db.prepare(
  `SELECT u.unique_id AS id, u.user_name AS name, u.avatar_version AS avatarVersion, COUNT(*) AS plays, MAX(h.started_at) AS last
   FROM play_history h JOIN users u ON u.unique_id = h.added_by
   WHERE (h.completed = 1 OR h.played_ms >= 30000) AND u.user_name IS NOT NULL
   GROUP BY u.unique_id ORDER BY plays DESC, last DESC LIMIT ?`
);

// Plays that count (finished or past 30 s) starting in [from, to), in play order
const qualifiedBetween = db.prepare(
  `SELECT track_json, track_key, added_by, started_at FROM play_history
   WHERE started_at >= ? AND started_at < ? AND (completed = 1 OR played_ms >= 30000) ORDER BY started_at, id`
);

export const add = ({ queueId, trackKey, track, addedBy, startedAt, playedMs, durationMs, completed }) =>
  insert.run(
    queueId ?? null,
    trackKey,
    JSON.stringify(track),
    addedBy ?? null,
    startedAt,
    playedMs,
    durationMs,
    completed ? 1 : 0,
    completed ? 0 : 1
  );

export const getPage = (before, limit) => page.all(before, limit);

export const getRecentlyPlayed = limit => recentlyPlayed.all(limit);

export const getMostPlayed = limit => mostPlayed.all(limit);

export const getTopArtists = limit => topArtists.all(limit);

export const getTopContributors = limit => topContributors.all(limit);

export const getQualifiedBetween = (from, to) => qualifiedBetween.all(from, to);

export const getKeysSince = since => keysSince.all(since).map(row => row.track_key);
