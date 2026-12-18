import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";
import { DATA_DIR } from "../utilities/config.js";
import { decodeDataUrl } from "../utilities/avatar.js";

// Append-only list; the index+1 is the schema version stored in PRAGMA user_version.
// An entry is SQL, or a function that receives the database.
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
  `,
  // Avatars move from base64 data URLs to blobs served over HTTP
  db => {
    db.exec(`ALTER TABLE users ADD COLUMN avatar_mime TEXT`);
    const set = db.prepare(`UPDATE users SET avatar = ?, avatar_mime = ?, avatar_version = 1 WHERE unique_id = ?`);
    db.prepare(`SELECT unique_id, profile_pic FROM users WHERE profile_pic IS NOT NULL`)
      .all()
      .forEach(({ unique_id, profile_pic }) => {
        const image = decodeDataUrl(profile_pic, Infinity);
        if (image) set.run(image.data, image.mime, unique_id);
      });
    db.exec(`ALTER TABLE users DROP COLUMN profile_pic`);
  },
  // Metadata comes from several providers: cache keys are prefixed by provider and resolutions keyed `<type>:<id>`
  `
  ALTER TABLE spotify_cache RENAME TO metadata_cache;
  UPDATE metadata_cache SET key = 'spotify:' || key;
  CREATE TABLE track_resolutions_new (
    track_key TEXT PRIMARY KEY,
    youtube_id TEXT NOT NULL,
    resolved_at INTEGER NOT NULL DEFAULT (unixepoch())
  );
  INSERT INTO track_resolutions_new (track_key, youtube_id, resolved_at)
    SELECT 'spotify:' || spotify_id, youtube_id, resolved_at FROM track_resolutions;
  DROP TABLE track_resolutions;
  ALTER TABLE track_resolutions_new RENAME TO track_resolutions;
  `,
  // Every play that lasted a few seconds
  `
  CREATE TABLE play_history (
    id INTEGER PRIMARY KEY,
    queue_id TEXT,
    track_key TEXT NOT NULL,
    track_json TEXT NOT NULL,
    added_by TEXT,
    started_at INTEGER NOT NULL,
    played_ms INTEGER NOT NULL DEFAULT 0,
    duration_ms INTEGER NOT NULL DEFAULT 0,
    completed INTEGER NOT NULL DEFAULT 0,
    skipped INTEGER NOT NULL DEFAULT 0
  );
  CREATE INDEX play_history_started_at ON play_history (started_at);
  CREATE INDEX play_history_track_key ON play_history (track_key);
  `,
  // Roles are host or user; the old admin becomes host and everyone else a user
  `
  UPDATE users SET account_type = CASE account_type WHEN 'admin' THEN 'host' ELSE 'user' END;
  `,
  // Preset avatars live in public/img/avatars; an upload and a preset never coexist
  `
  ALTER TABLE users ADD COLUMN avatar_preset TEXT;
  `,
  `
  ALTER TABLE users ADD COLUMN last_seen INTEGER;
  `,
  // One status per person; drawings are stored as JSON text
  `
  CREATE TABLE statuses (
    user_id TEXT PRIMARY KEY,
    text TEXT NOT NULL DEFAULT '',
    drawing_json TEXT,
    updated_at INTEGER NOT NULL,
    expires_at INTEGER NOT NULL
  );
  `,
  // One room for everyone; a message with a recipient is a whisper only the two of them see
  `
  CREATE TABLE chat_messages (
    id INTEGER PRIMARY KEY,
    sender TEXT NOT NULL,
    recipient TEXT,
    text TEXT NOT NULL DEFAULT '',
    drawing_json TEXT,
    created_at INTEGER NOT NULL
  );
  CREATE INDEX chat_messages_created_at ON chat_messages (created_at);
  CREATE INDEX chat_messages_recipient ON chat_messages (recipient, created_at);
  CREATE TABLE chat_reads (
    user_id TEXT PRIMARY KEY,
    up_to INTEGER NOT NULL
  );
  `,
  `
  CREATE TABLE playlists (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    created_by TEXT,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    saved_from_day TEXT
  );
  CREATE UNIQUE INDEX playlists_saved_from_day ON playlists (saved_from_day) WHERE saved_from_day IS NOT NULL;
  CREATE TABLE playlist_tracks (
    playlist_id INTEGER NOT NULL REFERENCES playlists (id) ON DELETE CASCADE,
    position INTEGER NOT NULL,
    track_json TEXT NOT NULL,
    track_key TEXT NOT NULL,
    added_by TEXT,
    added_at INTEGER NOT NULL,
    PRIMARY KEY (playlist_id, position)
  );
  `,
  // Host-controlled party toggles, values stored as JSON
  `
  CREATE TABLE party_settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );
  `,
  // Integrated loudness (LUFS) measured once per cached file
  `
  ALTER TABLE audio_cache ADD COLUMN loudness_lufs REAL;
  `,
  // The queue survives restarts; one row holding the engine items and where playback was
  `
  CREATE TABLE queue_state (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    items_json TEXT NOT NULL,
    current_index INTEGER NOT NULL,
    repeat TEXT NOT NULL,
    position_ms INTEGER NOT NULL DEFAULT 0,
    volume INTEGER NOT NULL DEFAULT 100,
    updated_at INTEGER NOT NULL
  );
  `,
  // A merged profile's old id, so a device still holding it can be moved over when it reconnects
  `
  CREATE TABLE user_aliases (
    old_id TEXT PRIMARY KEY,
    new_id TEXT NOT NULL
  );
  `,
  // Stats and merges look rows up by who added them
  `
  CREATE INDEX play_history_added_by ON play_history (added_by);
  CREATE INDEX library_songs_added_by ON library_songs (added_by);
  CREATE INDEX playlist_tracks_added_by ON playlist_tracks (added_by);
  CREATE INDEX playlists_created_by ON playlists (created_by);
  `
];

export const migrate = db => {
  const current = db.prepare(`PRAGMA user_version`).get().user_version;
  for (let v = current; v < MIGRATIONS.length; v++) {
    db.exec(`BEGIN`);
    try {
      if (typeof MIGRATIONS[v] === `function`) MIGRATIONS[v](db);
      else db.exec(MIGRATIONS[v]);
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
