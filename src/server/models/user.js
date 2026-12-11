import { db, transaction } from "./db.js";
import { randomPreset } from "../utilities/avatar-presets.js";

const COLUMNS = `unique_id, user_name, avatar_version, avatar_preset, account_type, limited, banned, last_seen`;

const find = db.prepare(`SELECT ${COLUMNS} FROM users WHERE unique_id = ?`);
const insert = db.prepare(`INSERT OR IGNORE INTO users (unique_id) VALUES (?)`);
const update = db.prepare(
  `UPDATE users SET user_name = ?, avatar = ?, avatar_mime = ?, avatar_preset = NULL, avatar_version = avatar_version + 1 WHERE unique_id = ?`
);
const presetStatement = db.prepare(
  `UPDATE users SET user_name = COALESCE(?, user_name), avatar = NULL, avatar_mime = NULL, avatar_preset = ?, avatar_version = avatar_version + 1 WHERE unique_id = ?`
);
const nameStatement = db.prepare(`UPDATE users SET user_name = ? WHERE unique_id = ?`);
const avatar = db.prepare(
  `SELECT avatar, avatar_mime, avatar_preset, avatar_version FROM users WHERE unique_id = ? AND (avatar IS NOT NULL OR avatar_preset IS NOT NULL)`
);
const taken = db.prepare(`SELECT 1 AS x FROM users WHERE user_name = ?`);
const setRoleStatement = db.prepare(`UPDATE users SET account_type = ? WHERE unique_id = ?`);
const setBannedStatement = db.prepare(`UPDATE users SET banned = ? WHERE unique_id = ?`);
const touchStatement = db.prepare(`UPDATE users SET last_seen = unixepoch() WHERE unique_id = ?`);
const hosts = db.prepare(
  `SELECT COUNT(*) AS n FROM users WHERE account_type = 'host' AND banned = 0 AND user_name IS NOT NULL AND user_name != ''`
);
const all = db.prepare(
  `SELECT unique_id AS id, user_name AS name, avatar_version AS avatarVersion, avatar_preset AS avatarPreset,
          account_type AS role, banned, last_seen AS lastSeen
   FROM users WHERE user_name IS NOT NULL AND user_name != '' ORDER BY user_name COLLATE NOCASE`
);

export const findUser = uniqueId => find.get(uniqueId);

// Everyone has an avatar from their first visit, so new (or never-set-up) users get a random preset
export const findOrCreate = uniqueId => {
  insert.run(uniqueId);
  let user = find.get(uniqueId);
  if (user.avatar_version === 0 && !user.avatar_preset) {
    const preset = randomPreset();
    if (preset) {
      presetStatement.run(null, preset.id, uniqueId);
      user = find.get(uniqueId);
    }
  }
  return user;
};

export const updateProfile = (uniqueId, userName, image) => {
  update.run(userName, image.data, image.mime, uniqueId);
  return find.get(uniqueId);
};

// A null userName keeps the current one
export const updatePreset = (uniqueId, userName, presetId) => {
  presetStatement.run(userName, presetId, uniqueId);
  return find.get(uniqueId);
};

// Presets come and go with the art set; anyone left on a retired face gets a fresh random one
export const reassignRetiredPresets = (isKnown, pick) => {
  const rows = db.prepare(`SELECT unique_id, avatar_preset FROM users WHERE avatar_preset IS NOT NULL`).all();
  const retired = rows.filter(row => !isKnown(row.avatar_preset));
  for (const row of retired) presetStatement.run(null, pick().id, row.unique_id);
  return retired.length;
};

export const getAvatar = uniqueId => avatar.get(uniqueId);

export const isUserNameTaken = userName => !!taken.get(userName);

export const setRole = (uniqueId, role) => {
  setRoleStatement.run(role, uniqueId);
  return find.get(uniqueId);
};

export const setBanned = (uniqueId, banned) => {
  setBannedStatement.run(banned ? 1 : 0, uniqueId);
  return find.get(uniqueId);
};

export const countHosts = () => hosts.get().n;

export const touch = uniqueId => touchStatement.run(uniqueId);

export const listAll = () => all.all().map(user => ({ ...user, banned: !!user.banned }));

export const findMany = ids =>
  ids.length
    ? db
        .prepare(
          `SELECT unique_id AS id, user_name AS name, avatar_version AS avatarVersion FROM users
           WHERE user_name IS NOT NULL AND unique_id IN (${ids.map(() => `?`).join(`,`)})`
        )
        .all(...ids)
    : [];

export const findPresent = ids =>
  ids.length
    ? db
        .prepare(
          `SELECT unique_id AS id, user_name AS name, avatar_version AS avatarVersion, avatar_preset AS avatarPreset, account_type AS role
           FROM users WHERE user_name IS NOT NULL AND unique_id IN (${ids.map(() => `?`).join(`,`)})`
        )
        .all(...ids)
    : [];

export const updateName = (uniqueId, userName) => {
  nameStatement.run(userName, uniqueId);
  return find.get(uniqueId);
};

const removeStatements = [`DELETE FROM users WHERE unique_id = ?`, `DELETE FROM statuses WHERE user_id = ?`, `DELETE FROM chat_reads WHERE user_id = ?`].map(sql => db.prepare(sql));

// Gone, not banned: they can join again as someone new. Their chat, plays and playlists stay, shown as "Guest".
export const removeUser = uniqueId => transaction(() => removeStatements.forEach(statement => statement.run(uniqueId)));
