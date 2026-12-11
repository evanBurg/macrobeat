import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import express from "express";
import { db } from "../models/db.js";
import { User } from "../models/index.js";
import { avatarPresets } from "../utilities/index.js";
import userroutes from "./user-routes.js";

const png = Buffer.concat([Buffer.from(`89504e470d0a1a0a`, `hex`), Buffer.alloc(20, 7)]);
let server;
let base;
const online = new Set();

beforeAll(async () => {
  const app = express();
  app.use(`/api`, userroutes({ isOnline: id => online.has(id) }));
  await new Promise(resolve => (server = app.listen(0, resolve)));
  base = `http://127.0.0.1:${server.address().port}`;
});
afterAll(() => server.close());
beforeEach(() => {
  db.exec(`DELETE FROM users`);
  online.clear();
});

const get = (url, headers) => fetch(base + url, { redirect: `manual`, headers });

describe(`GET /api/user/:id/avatar`, () => {
  it(`redirects to the preset file without caching the redirect immutably`, async () => {
    const { avatar_preset } = User.findOrCreate(`a`);
    const res = await get(`/api/user/a/avatar?v=1`);
    expect(res.status).toBe(302);
    expect(res.headers.get(`location`)).toBe(avatarPresets.findPreset(avatar_preset).file);
    expect(res.headers.get(`cache-control`)).toBe(`no-cache`);
  });

  it(`serves an upload with immutable caching when versioned`, async () => {
    User.findOrCreate(`a`);
    User.updateProfile(`a`, `Ann`, { data: png, mime: `image/png` });
    const res = await get(`/api/user/a/avatar?v=2`);
    expect(res.status).toBe(200);
    expect(res.headers.get(`content-type`)).toBe(`image/png`);
    expect(res.headers.get(`cache-control`)).toMatch(/immutable/);
    expect(Buffer.from(await res.arrayBuffer()).equals(png)).toBe(true);
  });

  it(`goes back to the redirect after a preset replaces the upload`, async () => {
    User.findOrCreate(`a`);
    User.updateProfile(`a`, `Ann`, { data: png, mime: `image/png` });
    User.updatePreset(`a`, null, avatarPresets.manifest.avatars[2].id);
    const res = await get(`/api/user/a/avatar?v=3`);
    expect(res.status).toBe(302);
    expect(res.headers.get(`location`)).toBe(avatarPresets.manifest.avatars[2].file);
  });

  it(`is a 404, not a crash, when the user has neither a preset nor a picture`, async () => {
    db.prepare(`INSERT INTO users (unique_id, user_name) VALUES (?, ?)`).run(`bare`, `Bare`);
    expect((await get(`/api/user/bare/avatar?v=1`)).status).toBe(404);
    expect((await get(`/api/user/nobody/avatar`)).status).toBe(404);
  });

  it(`is a 404 when the stored preset is no longer in the manifest`, async () => {
    User.findOrCreate(`a`);
    db.prepare(`UPDATE users SET avatar_preset = 'gone' WHERE unique_id = 'a'`).run();
    expect((await get(`/api/user/a/avatar`)).status).toBe(404);
  });
});

describe(`GET /api/avatars`, () => {
  it(`returns the manifest`, async () => {
    const body = await (await get(`/api/avatars`)).json();
    expect(body.avatars).toHaveLength(avatarPresets.manifest.avatars.length);
    expect(body.avatars.length).toBeGreaterThan(0);
    expect(body.avatars[0]).toMatchObject({ id: expect.any(String), name: expect.any(String), style: expect.any(String), file: expect.any(String) });
    expect(Array.isArray(body.credits)).toBe(true);
  });
});

describe(`GET /api/users`, () => {
  const setup = () => {
    User.findOrCreate(`h`);
    User.findOrCreate(`g`);
    User.updateName(`h`, `Host`);
    User.updateName(`g`, `Guest`);
    User.setRole(`h`, `host`);
    online.add(`g`);
  };

  it(`returns every named user to a host`, async () => {
    setup();
    const res = await get(`/api/users`, { "x-macrobeat-user": `h` });
    expect(res.status).toBe(200);
    const users = await res.json();
    expect(users.map(u => [u.id, u.role, u.online, u.banned])).toEqual([
      [`g`, `user`, true, false],
      [`h`, `host`, false, false]
    ]);
    expect(Object.keys(users[0]).sort()).toEqual([`avatarPreset`, `avatarVersion`, `banned`, `id`, `lastSeen`, `name`, `online`, `role`]);
  });

  it(`refuses guests, strangers and missing headers with 403`, async () => {
    setup();
    expect((await get(`/api/users`, { "x-macrobeat-user": `g` })).status).toBe(403);
    expect((await get(`/api/users`, { "x-macrobeat-user": `nobody` })).status).toBe(403);
    expect((await get(`/api/users`)).status).toBe(403);
  });

  it(`refuses a banned host`, async () => {
    setup();
    User.setBanned(`h`, true);
    expect((await get(`/api/users`, { "x-macrobeat-user": `h` })).status).toBe(403);
  });
});

describe(`User.removeUser`, () => {
  it(`deletes the person and their status so they drop off the list and can rejoin fresh`, async () => {
    User.findOrCreate(`h`);
    User.updateName(`h`, `Host`);
    User.setRole(`h`, `host`);
    User.findOrCreate(`g`);
    User.updateName(`g`, `Guest`);
    User.setBanned(`g`, true);
    db.prepare(`INSERT OR REPLACE INTO statuses (user_id, text, updated_at, expires_at) VALUES ('g', 'hi', 1, 2)`).run();
    User.removeUser(`g`);
    expect(User.findUser(`g`)).toBeUndefined();
    expect(db.prepare(`SELECT 1 FROM statuses WHERE user_id = 'g'`).get()).toBeUndefined();
    const users = await (await get(`/api/users`, { "x-macrobeat-user": `h` })).json();
    expect(users.map(u => u.id)).toEqual([`h`]);
    expect(User.findOrCreate(`g`).banned).toBe(0);
  });
});
