import { db } from "./db.js";

const upsert = db.prepare(
  `INSERT INTO statuses (user_id, text, drawing_json, updated_at, expires_at) VALUES (?, ?, ?, ?, ?)
   ON CONFLICT (user_id) DO UPDATE SET text = excluded.text, drawing_json = excluded.drawing_json,
     updated_at = excluded.updated_at, expires_at = excluded.expires_at`
);
const remove = db.prepare(`DELETE FROM statuses WHERE user_id = ?`);
const find = db.prepare(`SELECT user_id, text, drawing_json, updated_at, expires_at FROM statuses WHERE user_id = ? AND expires_at > ?`);
const active = db.prepare(
  `SELECT s.user_id, s.text, s.drawing_json, s.updated_at, s.expires_at FROM statuses s
   JOIN users u ON u.unique_id = s.user_id
   WHERE s.expires_at > ? AND u.banned = 0 AND u.user_name IS NOT NULL ORDER BY s.updated_at DESC`
);
const expired = db.prepare(`DELETE FROM statuses WHERE expires_at <= ? RETURNING user_id`);

export const set = ({ userId, text, drawingJson, updatedAt, expiresAt }) => upsert.run(userId, text, drawingJson, updatedAt, expiresAt);

export const clear = userId => remove.run(userId).changes > 0;

export const findActive = (userId, now) => find.get(userId, now);

export const listActive = now => active.all(now);

export const purgeExpired = now => expired.all(now).map(row => row.user_id);
