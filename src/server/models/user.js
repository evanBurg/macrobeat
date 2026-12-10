import { db } from "./db.js";

const find = db.prepare(`SELECT * FROM users WHERE unique_id = ?`);
const insert = db.prepare(`INSERT OR IGNORE INTO users (unique_id) VALUES (?)`);
const update = db.prepare(`UPDATE users SET user_name = ?, profile_pic = ? WHERE unique_id = ?`);
const taken = db.prepare(`SELECT 1 AS x FROM users WHERE user_name = ?`);

export const findOrCreate = uniqueId => {
  insert.run(uniqueId);
  return find.get(uniqueId);
};

export const updateProfile = (uniqueId, userName, profilePic) => update.run(userName, profilePic, uniqueId);

export const isUserNameTaken = userName => !!taken.get(userName);
