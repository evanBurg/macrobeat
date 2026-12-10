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
