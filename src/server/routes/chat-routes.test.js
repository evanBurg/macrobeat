import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import express from "express";
import chatroutes from "./chat-routes.js";
import statusroutes from "./status-routes.js";
import { send, resetLimits } from "../services/chat.js";
import { setStatus, resetLimits as resetSocial } from "../services/social.js";
import { User } from "../models/index.js";
import { resetDb, makeUser } from "../services/test-helpers.js";

let server;
let base;

beforeAll(async () => {
  const app = express();
  app.use(`/api`, chatroutes, statusroutes);
  await new Promise(resolve => (server = app.listen(0, resolve)));
  base = `http://127.0.0.1:${server.address().port}`;
});
afterAll(() => server.close());
beforeEach(() => {
  resetDb();
  resetLimits();
  resetSocial();
  [`a`, `b`, `c`].forEach(id => makeUser(id));
});

const get = (url, user) => fetch(base + url, { headers: user ? { "x-macrobeat-user": user } : {} });
const texts = async (user, query = ``) => (await (await get(`/api/chat/room${query}`, user)).json()).items.map(m => m.text);

describe(`GET /api/chat/room`, () => {
  it(`names the people in the page, offline or not`, async () => {
    send(User.findUser(`a`), { text: `hello` });
    send(User.findUser(`b`), { to: `a`, text: `psst` });
    const body = await (await get(`/api/chat/room`, `a`)).json();
    expect(body.users.map(u => u.id).sort()).toEqual([`a`, `b`]);
    expect(body.users[0]).toHaveProperty(`name`);
    expect(body.users[0]).toHaveProperty(`avatarVersion`);
  });

  it(`returns the room plus only your whispers, interleaved`, async () => {
    send(User.findUser(`a`), { text: `hello` });
    send(User.findUser(`a`), { to: `b`, text: `secret` });
    send(User.findUser(`c`), { text: `hi all` });
    send(User.findUser(`b`), { to: `a`, text: `reply` });
    expect(await texts(`a`)).toEqual([`hello`, `secret`, `hi all`, `reply`]);
    expect(await texts(`b`)).toEqual([`hello`, `secret`, `hi all`, `reply`]);
    expect(await texts(`c`)).toEqual([`hello`, `hi all`]);
    const body = await (await get(`/api/chat/room?limit=1`, `a`)).json();
    expect(body.items[0]).toMatchObject({ from: `b`, to: `a`, text: `reply` });
    expect(body.nextBefore).toBe(body.items[0].createdAt);
  });

  it(`refuses missing, unknown, unnamed and banned callers`, async () => {
    User.findOrCreate(`bare`);
    User.setBanned(`b`, true);
    for (const user of [undefined, `nobody`, `bare`, `b`]) expect((await get(`/api/chat/room`, user)).status).toBe(403);
    expect((await get(`/api/chat/unread`)).status).toBe(403);
  });
});

describe(`GET /api/chat/unread`, () => {
  it(`counts what the caller hasn't read`, async () => {
    send(User.findUser(`a`), { text: `one` });
    send(User.findUser(`a`), { to: `c`, text: `two` });
    expect(await (await get(`/api/chat/unread`, `b`)).json()).toEqual({ unread: 1 });
    expect(await (await get(`/api/chat/unread`, `c`)).json()).toEqual({ unread: 2 });
  });
});

describe(`GET /api/statuses`, () => {
  it(`lists active statuses`, async () => {
    setStatus(`a`, { text: `hi` });
    const list = await (await get(`/api/statuses`)).json();
    expect(list).toEqual([expect.objectContaining({ userId: `a`, text: `hi`, drawing: null, updatedAt: expect.any(Number) })]);
  });
});

