import { db } from "./db.js";

const COLUMNS = `id, sender, recipient, text, drawing_json, created_at`;

const insert = db.prepare(`INSERT INTO chat_messages (sender, recipient, text, drawing_json, created_at) VALUES (?, ?, ?, ?, ?)`);
const find = db.prepare(`SELECT ${COLUMNS} FROM chat_messages WHERE id = ?`);
const remove = db.prepare(`DELETE FROM chat_messages WHERE id = ?`);
// The room timeline: everyone's messages plus the whispers this user sent or received
const page = db.prepare(
  `SELECT ${COLUMNS} FROM chat_messages
   WHERE created_at < ? AND (recipient IS NULL OR sender = ? OR recipient = ?)
   ORDER BY created_at DESC, id DESC LIMIT ?`
);
const unread = db.prepare(
  `SELECT COUNT(*) AS n FROM chat_messages
   WHERE sender != ? AND (recipient IS NULL OR recipient = ?)
     AND created_at > COALESCE((SELECT up_to FROM chat_reads WHERE user_id = ?), 0)`
);
const markRead = db.prepare(
  `INSERT INTO chat_reads (user_id, up_to) VALUES (?, ?) ON CONFLICT (user_id) DO UPDATE SET up_to = MAX(up_to, excluded.up_to)`
);
const readMark = db.prepare(`SELECT up_to FROM chat_reads WHERE user_id = ?`);
const prune = db.prepare(`DELETE FROM chat_messages WHERE created_at < ?`);
const latest = db.prepare(`SELECT MAX(created_at) AS last FROM chat_messages`);

export const add = ({ from, to, text, drawingJson, createdAt }) =>
  Number(insert.run(from, to, text, drawingJson, createdAt).lastInsertRowid);

export const findById = id => find.get(id);

export const deleteById = id => remove.run(id).changes > 0;

export const getPage = (userId, before, limit) => page.all(before, userId, userId, limit);

export const countUnread = userId => unread.get(userId, userId, userId).n;

export const setRead = (userId, upTo) => markRead.run(userId, upTo);

export const getRead = userId => readMark.get(userId)?.up_to ?? 0;

export const pruneBefore = cutoff => prune.run(cutoff).changes;

export const lastCreatedAt = () => latest.get().last ?? 0;
