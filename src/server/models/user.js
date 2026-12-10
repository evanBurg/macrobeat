import { db } from "./db.js";

const find = db.prepare(`SELECT unique_id, user_name, avatar_version, account_type, limited, banned FROM users WHERE unique_id = ?`);
const insert = db.prepare(`INSERT OR IGNORE INTO users (unique_id) VALUES (?)`);
const update = db.prepare(
  `UPDATE users SET user_name = ?, avatar = ?, avatar_mime = ?, avatar_version = avatar_version + 1 WHERE unique_id = ?`
);
const avatar = db.prepare(`SELECT avatar, avatar_mime, avatar_version FROM users WHERE unique_id = ? AND avatar IS NOT NULL`);
const taken = db.prepare(`SELECT 1 AS x FROM users WHERE user_name = ?`);

export const findOrCreate = uniqueId => {
  insert.run(uniqueId);
  return find.get(uniqueId);
};

export const updateProfile = (uniqueId, userName, image) => {
  update.run(userName, image.data, image.mime, uniqueId);
  return find.get(uniqueId);
};

export const getAvatar = uniqueId => avatar.get(uniqueId);

export const isUserNameTaken = userName => !!taken.get(userName);

export const findMany = ids =>
  ids.length
    ? db
        .prepare(
          `SELECT unique_id AS id, user_name AS name, avatar_version AS avatarVersion FROM users
           WHERE user_name IS NOT NULL AND unique_id IN (${ids.map(() => `?`).join(`,`)})`
        )
        .all(...ids)
    : [];
