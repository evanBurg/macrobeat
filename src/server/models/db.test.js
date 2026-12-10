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
