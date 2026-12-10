import { db } from "./db.js";

const find = db.prepare(`SELECT id, path, bytes, last_used FROM audio_cache WHERE id = ?`);
const upsert = db.prepare(
  `INSERT INTO audio_cache (id, path, bytes, last_used) VALUES (?, ?, ?, ?)
   ON CONFLICT (id) DO UPDATE SET path = excluded.path, bytes = excluded.bytes, last_used = excluded.last_used`
);
const touchRow = db.prepare(`UPDATE audio_cache SET last_used = ? WHERE id = ?`);
const deleteRow = db.prepare(`DELETE FROM audio_cache WHERE id = ?`);
const oldestFirst = db.prepare(`SELECT id, path, bytes, last_used FROM audio_cache ORDER BY last_used ASC`);

export const get = id => find.get(id);

export const put = (id, path, bytes) => upsert.run(id, path, bytes, Date.now());

export const touch = id => touchRow.run(Date.now(), id);

export const remove = id => deleteRow.run(id);

export const all = () => oldestFirst.all();

const setLoudnessRow = db.prepare(`UPDATE audio_cache SET loudness_lufs = ? WHERE id = ?`);
const findLoudness = db.prepare(`SELECT loudness_lufs FROM audio_cache WHERE id = ?`);
const unmeasuredRows = db.prepare(`SELECT id, path FROM audio_cache WHERE loudness_lufs IS NULL ORDER BY last_used DESC`);

export const setLoudness = (id, lufs) => setLoudnessRow.run(lufs, id);

export const getLoudness = id => findLoudness.get(id)?.loudness_lufs ?? null;

export const unmeasured = () => unmeasuredRows.all();
