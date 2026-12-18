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

const merged = db.prepare(`SELECT unique_id, banned, limited, account_type, last_seen FROM users WHERE unique_id = ?`);
const reassignColumns = [
  [`play_history`, `added_by`],
  [`library_songs`, `added_by`],
  [`chat_messages`, `sender`],
  [`chat_messages`, `recipient`],
  [`playlists`, `created_by`],
  [`playlist_tracks`, `added_by`]
];

// The saved queue holds addedBy inside its JSON
const remapQueueJson = (fromId, toId) => {
  const row = db.prepare(`SELECT items_json FROM queue_state WHERE id = 1`).get();
  if (!row) return;
  const saved = JSON.parse(row.items_json);
  const items = Array.isArray(saved) ? saved : saved?.items;
  if (!Array.isArray(items) || !items.some(item => item?.addedBy === fromId)) return;
  items.forEach(item => item?.addedBy === fromId && (item.addedBy = toId));
  db.prepare(`UPDATE queue_state SET items_json = ? WHERE id = 1`).run(JSON.stringify(saved));
};

export const aliasOf = id => db.prepare(`SELECT new_id FROM user_aliases WHERE old_id = ?`).get(id)?.new_id ?? null;

// Everything a person owns, moved from one id to another
const moveRows = (fromId, toId) => {
  // Messages between the two would become notes to self
  db.prepare(`DELETE FROM chat_messages WHERE (sender = ? AND recipient = ?) OR (sender = ? AND recipient = ?)`).run(fromId, toId, toId, fromId);
  reassignColumns.forEach(([table, column]) => db.prepare(`UPDATE ${table} SET ${column} = ? WHERE ${column} = ?`).run(toId, fromId));
  db.prepare(
    `INSERT INTO chat_reads (user_id, up_to) SELECT ?, up_to FROM chat_reads WHERE user_id = ?
     ON CONFLICT (user_id) DO UPDATE SET up_to = MAX(up_to, excluded.up_to)`
  ).run(toId, fromId);
  db.prepare(`DELETE FROM chat_reads WHERE user_id = ?`).run(fromId);
  // Keep the target's status; take the old one only when there is none
  db.prepare(`UPDATE OR IGNORE statuses SET user_id = ? WHERE user_id = ?`).run(toId, fromId);
  db.prepare(`DELETE FROM statuses WHERE user_id = ?`).run(fromId);
  remapQueueJson(fromId, toId);
};

// Folds one device's profile into another in a single transaction; the first id's row is deleted.
// Name and avatar stay the target's; host and banned win if either had them.
export const merge = (fromId, toId) =>
  transaction(() => {
    const from = merged.get(fromId);
    const to = merged.get(toId);
    if (!to) throw new Error(`no user ${toId} to merge into`);
    if (!from) return find.get(toId);
    moveRows(fromId, toId);
    const role = from.account_type === `host` || to.account_type === `host` ? `host` : to.account_type;
    db.prepare(`UPDATE users SET account_type = ?, banned = ?, limited = ?, last_seen = MAX(COALESCE(last_seen, 0), ?) WHERE unique_id = ?`).run(
      role,
      from.banned || to.banned ? 1 : 0,
      from.limited || to.limited ? 1 : 0,
      from.last_seen ?? 0,
      toId
    );
    db.prepare(`DELETE FROM users WHERE unique_id = ?`).run(fromId);
    db.prepare(`UPDATE user_aliases SET new_id = ? WHERE new_id = ?`).run(toId, fromId);
    db.prepare(`INSERT OR REPLACE INTO user_aliases (old_id, new_id) VALUES (?, ?)`).run(fromId, toId);
    return find.get(toId);
  });

// Anything still under a merged id (saved by a server that missed the merge, or a device that came back) moves to the merged profile
export const healAliases = () =>
  db.prepare(`SELECT old_id, new_id FROM user_aliases`).all().forEach(({ old_id, new_id }) => {
    if (!merged.get(new_id)) return;
    if (merged.get(old_id)) merge(old_id, new_id);
    else transaction(() => moveRows(old_id, new_id));
  });
