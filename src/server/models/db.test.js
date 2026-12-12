import { describe, it, expect } from "vitest";
import { DatabaseSync } from "node:sqlite";
import { MIGRATIONS, migrate } from "./db.js";

const png = Buffer.from(`89504e470d0a1a0a`, `hex`);

describe(`avatar migration`, () => {
  it(`converts base64 profile pictures into blobs`, () => {
    const old = new DatabaseSync(`:memory:`);
    old.exec(MIGRATIONS[0]);
    old.exec(`PRAGMA user_version = 1`);
    old.prepare(`INSERT INTO users (unique_id, user_name, profile_pic) VALUES (?, ?, ?)`).run(
      `a`,
      `Ann`,
      `data:image/png;base64,${png.toString(`base64`)}`
    );
    old.prepare(`INSERT INTO users (unique_id, user_name, profile_pic) VALUES (?, ?, ?)`).run(`b`, `Bob`, `not a data url`);
    old.prepare(`INSERT INTO users (unique_id) VALUES (?)`).run(`c`);

    migrate(old);

    const rows = Object.fromEntries(old.prepare(`SELECT * FROM users`).all().map(row => [row.unique_id, row]));
    expect(Buffer.from(rows.a.avatar).equals(png)).toBe(true);
    expect(rows.a).toMatchObject({ avatar_mime: `image/png`, avatar_version: 1, user_name: `Ann` });
    expect(rows.b.avatar).toBeNull();
    expect(rows.b.avatar_version).toBe(0);
    expect(rows.c.avatar).toBeNull();
    expect(`profile_pic` in rows.a).toBe(false);
    expect(old.prepare(`PRAGMA user_version`).get().user_version).toBe(MIGRATIONS.length);
  });
});

describe(`metadata cache migration`, () => {
  it(`renames the cache and keys resolutions by type`, () => {
    const old = new DatabaseSync(`:memory:`);
    MIGRATIONS.slice(0, 2).forEach(step => (typeof step === `function` ? step(old) : old.exec(step)));
    old.exec(`PRAGMA user_version = 2`);
    old.prepare(`INSERT INTO spotify_cache (key, json, expires_at) VALUES (?, ?, ?)`).run(`search:song`, `{"a":1}`, 4102444800);
    old.prepare(`INSERT INTO spotify_cache (key, json, expires_at) VALUES (?, ?, ?)`).run(`artist:someone`, `{"b":2}`, 4102444800);
    old.prepare(`INSERT INTO track_resolutions (spotify_id, youtube_id, resolved_at) VALUES (?, ?, ?)`).run(`sp1`, `yt1`, 1700000000);
    old.prepare(`INSERT INTO track_resolutions (spotify_id, youtube_id) VALUES (?, ?)`).run(`sp2`, `yt2`);

    migrate(old);

    const cache = old.prepare(`SELECT key, json FROM metadata_cache ORDER BY key`).all();
    expect(cache.map(row => ({ ...row }))).toEqual([
      { key: `spotify:artist:someone`, json: `{"b":2}` },
      { key: `spotify:search:song`, json: `{"a":1}` }
    ]);
    const resolutions = old.prepare(`SELECT track_key, youtube_id, resolved_at FROM track_resolutions ORDER BY track_key`).all();
    expect(resolutions[0]).toMatchObject({ track_key: `spotify:sp1`, youtube_id: `yt1`, resolved_at: 1700000000 });
    expect(resolutions[1]).toMatchObject({ track_key: `spotify:sp2`, youtube_id: `yt2` });
    expect(() => old.prepare(`SELECT 1 FROM spotify_cache`).get()).toThrow();
    expect(old.prepare(`PRAGMA user_version`).get().user_version).toBe(MIGRATIONS.length);
  });
});

describe(`play history migration`, () => {
  it(`adds the table and indexes to an existing database`, () => {
    const old = new DatabaseSync(`:memory:`);
    MIGRATIONS.slice(0, 3).forEach(step => (typeof step === `function` ? step(old) : old.exec(step)));
    old.exec(`PRAGMA user_version = 3`);
    old.prepare(`INSERT INTO users (unique_id, user_name) VALUES (?, ?)`).run(`a`, `Ann`);

    migrate(old);

    old.prepare(`INSERT INTO play_history (queue_id, track_key, track_json, started_at) VALUES (?, ?, ?, ?)`).run(`q`, `youtube:x`, `{}`, 5);
    expect(old.prepare(`SELECT played_ms, completed, skipped FROM play_history`).get()).toMatchObject({ played_ms: 0, completed: 0, skipped: 0 });
    const indexes = old.prepare(`SELECT name FROM sqlite_master WHERE type = 'index' AND tbl_name = 'play_history'`).all().map(row => row.name);
    expect(indexes).toEqual(expect.arrayContaining([`play_history_started_at`, `play_history_track_key`]));
    expect(old.prepare(`SELECT user_name FROM users`).get().user_name).toBe(`Ann`);
    expect(old.prepare(`PRAGMA user_version`).get().user_version).toBe(MIGRATIONS.length);
  });
});

describe(`roles and preset avatar migrations`, () => {
  it(`maps admin to host, everything else to user, and adds the new columns`, () => {
    const old = new DatabaseSync(`:memory:`);
    MIGRATIONS.slice(0, 4).forEach(step => (typeof step === `function` ? step(old) : old.exec(step)));
    old.exec(`PRAGMA user_version = 4`);
    const add = old.prepare(`INSERT INTO users (unique_id, user_name, account_type) VALUES (?, ?, ?)`);
    add.run(`a`, `Ann`, `admin`);
    add.run(`m`, `Mo`, `mod`);
    add.run(`u`, `Uma`, `user`);
    add.run(`w`, `Weird`, `whatever`);

    migrate(old);

    const roles = Object.fromEntries(old.prepare(`SELECT unique_id, account_type FROM users`).all().map(row => [row.unique_id, row.account_type]));
    expect(roles).toEqual({ a: `host`, m: `user`, u: `user`, w: `user` });
    const row = old.prepare(`SELECT avatar_preset, last_seen, user_name FROM users WHERE unique_id = 'a'`).get();
    expect(row).toMatchObject({ avatar_preset: null, last_seen: null, user_name: `Ann` });
    expect(old.prepare(`PRAGMA user_version`).get().user_version).toBe(MIGRATIONS.length);
  });
});
