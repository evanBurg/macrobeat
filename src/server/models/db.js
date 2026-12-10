import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";
import { DATA_DIR } from "../utilities/config.js";

// Append-only list; the index+1 is the schema version stored in PRAGMA user_version.
export const MIGRATIONS = [
  `
  CREATE TABLE users (
    unique_id TEXT PRIMARY KEY,
    user_name TEXT,
    profile_pic TEXT,
    avatar BLOB,
    avatar_version INTEGER NOT NULL DEFAULT 0,
    account_type TEXT NOT NULL DEFAULT 'user',
    date_created INTEGER NOT NULL DEFAULT (unixepoch()),
    limited INTEGER NOT NULL DEFAULT 0,
    banned INTEGER NOT NULL DEFAULT 0
  );
  CREATE TABLE library_songs (
    id TEXT NOT NULL,
    source TEXT NOT NULL,
    title TEXT NOT NULL,
    artist TEXT NOT NULL DEFAULT 'Unknown',
    album TEXT NOT NULL DEFAULT 'Unknown',
    image TEXT,
    length_s INTEGER NOT NULL DEFAULT 0,
    artist_image TEXT,
    added_by TEXT,
    added_at INTEGER NOT NULL DEFAULT (unixepoch()),
    PRIMARY KEY (source, id)
  );
  CREATE TABLE artist_images (
    string_name TEXT PRIMARY KEY,
    spotify_id TEXT,
    image_link TEXT NOT NULL
  );
  CREATE TABLE spotify_cache (
    key TEXT PRIMARY KEY,
    json TEXT NOT NULL,
    expires_at INTEGER NOT NULL
  );
  CREATE TABLE track_resolutions (
    spotify_id TEXT PRIMARY KEY,
    youtube_id TEXT NOT NULL,
    resolved_at INTEGER NOT NULL DEFAULT (unixepoch())
  );
  CREATE TABLE audio_cache (
    id TEXT PRIMARY KEY,
    path TEXT NOT NULL,
    bytes INTEGER NOT NULL,
    last_used INTEGER NOT NULL
  );
  `
];

export const migrate = db => {
  const current = db.prepare(`PRAGMA user_version`).get().user_version;
  for (let v = current; v < MIGRATIONS.length; v++) {
    db.exec(`BEGIN`);
    try {
      db.exec(MIGRATIONS[v]);
      db.exec(`PRAGMA user_version = ${v + 1}`);
      db.exec(`COMMIT`);
    } catch (err) {
      db.exec(`ROLLBACK`);
      throw err;
    }
  }
};

const openDb = (file = process.env.DB_FILE || path.join(DATA_DIR, `macrobeat.db`)) => {
  if (file !== `:memory:`) fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec(`PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;`);
  migrate(db);
  return db;
};


export const db = openDb();

export const transaction = fn => {
  db.exec(`BEGIN`);
  try {
    const result = fn();
    db.exec(`COMMIT`);
    return result;
  } catch (err) {
    db.exec(`ROLLBACK`);
    throw err;
  }
};
