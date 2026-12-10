import { db, transaction } from "./db.js";

const insertPlaylist = db.prepare(
  `INSERT INTO playlists (name, created_by, created_at, updated_at, saved_from_day) VALUES (?, ?, ?, ?, ?)`
);
const insertTrack = db.prepare(
  `INSERT INTO playlist_tracks (playlist_id, position, track_json, track_key, added_by, added_at) VALUES (?, ?, ?, ?, ?, ?)`
);
const find = db.prepare(`SELECT id, name, created_by, created_at, updated_at, saved_from_day FROM playlists WHERE id = ?`);
const all = db.prepare(
  `SELECT p.id, p.name, p.created_by, p.created_at, p.updated_at, p.saved_from_day,
          (SELECT COUNT(*) FROM playlist_tracks t WHERE t.playlist_id = p.id) AS track_count
   FROM playlists p ORDER BY p.updated_at DESC, p.id DESC`
);
const covers = db.prepare(
  `SELECT playlist_id, json_extract(track_json, '$.Image') AS image FROM playlist_tracks WHERE position < 4 ORDER BY playlist_id, position`
);
const tracks = db.prepare(
  `SELECT position, track_json, track_key, added_by, added_at FROM playlist_tracks WHERE playlist_id = ? ORDER BY position`
);
const rename = db.prepare(`UPDATE playlists SET name = ?, updated_at = ? WHERE id = ?`);
const touch = db.prepare(`UPDATE playlists SET updated_at = ? WHERE id = ?`);
const remove = db.prepare(`DELETE FROM playlists WHERE id = ?`);
const clearTracks = db.prepare(`DELETE FROM playlist_tracks WHERE playlist_id = ?`);
const savedDays = db.prepare(`SELECT saved_from_day AS day, id FROM playlists WHERE saved_from_day IS NOT NULL`);

// Rows are `{ track_json, track_key, added_by, added_at }`; positions follow the array order
const writeTracks = (id, rows) => rows.forEach((row, i) => insertTrack.run(id, i, row.track_json, row.track_key, row.added_by ?? null, row.added_at));

export const create = ({ name, createdBy, savedFromDay = null, rows = [], now }) =>
  transaction(() => {
    const id = Number(insertPlaylist.run(name, createdBy, now, now, savedFromDay).lastInsertRowid);
    writeTracks(id, rows);
    return id;
  });

export const findById = id => find.get(id);

export const list = () => all.all();

export const getCovers = () => covers.all();

export const getTracks = id => tracks.all(id);

export const setName = (id, name, now) => rename.run(name, now, id);

export const deleteById = id => remove.run(id).changes > 0;

export const setTracks = (id, rows, now) =>
  transaction(() => {
    clearTracks.run(id);
    writeTracks(id, rows);
    touch.run(now, id);
  });

export const getSavedDays = () => savedDays.all();
