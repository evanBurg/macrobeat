import { describe, it, expect, beforeEach, afterEach } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { loadHostSecret, createHostSecret } from "./host-secret.js";
import { createHostClaim, MAX_TRIES, WINDOW_MS, NOT_VALID, TOO_MANY } from "./host-claim.js";
import { createParty } from "./party.js";
import partyroutes from "../routes/party-routes.js";
import express from "express";

let dir;
beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), `macrobeat-secret-`));
});
afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

describe(`loadHostSecret`, () => {
  it(`generates 16 url-safe characters and saves them`, () => {
    const secret = loadHostSecret({ dir, env: {} });
    expect(secret).toMatch(/^[A-Za-z0-9_-]{16}$/);
    expect(fs.readFileSync(path.join(dir, `host-secret.txt`), `utf8`).trim()).toBe(secret);
  });

  it(`keeps the same secret across restarts`, () => {
    expect(loadHostSecret({ dir, env: {} })).toBe(loadHostSecret({ dir, env: {} }));
  });

  it(`creates the data directory when it is missing`, () => {
    const nested = path.join(dir, `a`, `b`);
    expect(loadHostSecret({ dir: nested, env: {} })).toHaveLength(16);
  });

  it.skipIf(process.platform === `win32`)(`saves the file with mode 0600`, () => {
    loadHostSecret({ dir, env: {} });
    expect(fs.statSync(path.join(dir, `host-secret.txt`)).mode & 0o777).toBe(0o600);
  });

  it(`prefers HOST_SECRET and does not write a file`, () => {
    expect(loadHostSecret({ dir, env: { HOST_SECRET: ` my-own-secret ` } })).toBe(`my-own-secret`);
    expect(fs.existsSync(path.join(dir, `host-secret.txt`))).toBe(false);
  });

  it(`ignores a HOST_SECRET shorter than 8 characters`, () => {
    const secret = loadHostSecret({ dir, env: { HOST_SECRET: `short` } });
    expect(secret).toMatch(/^[A-Za-z0-9_-]{16}$/);
  });

  it(`replaces a saved secret that is too short`, () => {
    fs.writeFileSync(path.join(dir, `host-secret.txt`), `abc\n`);
    expect(loadHostSecret({ dir, env: {} })).toHaveLength(16);
  });
});

describe(`createHostSecret`, () => {
  const make = (joinUrl = `http://10.0.0.5:5173/`) => createHostSecret({ secret: `abcdefgh12345678`, getJoinUrl: () => joinUrl });

  it(`builds the claim url from the join url`, () => {
    expect(make().claimUrl()).toBe(`http://10.0.0.5:5173/host/abcdefgh12345678`);
    expect(make(`https://party.example.com`).claimUrl()).toBe(`https://party.example.com/host/abcdefgh12345678`);
  });

  it(`accepts only the exact secret`, () => {
    const secret = make();
    expect(secret.matches(`abcdefgh12345678`)).toBe(true);
    expect(secret.matches(`abcdefgh12345679`)).toBe(false);
  });

  it(`rejects a different length and non-strings without throwing`, () => {
    const secret = make();
    expect(secret.matches(`abcdefgh1234567`)).toBe(false);
    expect(secret.matches(`abcdefgh12345678x`)).toBe(false);
    expect(secret.matches(``)).toBe(false);
    expect(secret.matches(undefined)).toBe(false);
    expect(secret.matches({ a: 1 })).toBe(false);
  });
});

describe(`createHostClaim`, () => {
  let time;
  const make = () => createHostClaim({ hostSecret: createHostSecret({ secret: `abcdefgh12345678`, getJoinUrl: () => `http://x/` }), now: () => time });
  beforeEach(() => (time = 1000));

  it(`accepts the right secret and rejects a wrong one`, () => {
    const claim = make();
    expect(claim.check({ userId: `a`, address: `1.1.1.1`, secret: `abcdefgh12345678` })).toEqual({ ok: true });
    expect(claim.check({ userId: `b`, address: `2.2.2.2`, secret: `wrongwrong123456` })).toEqual({ ok: false, message: NOT_VALID });
    expect(claim.check({ userId: `c`, address: `3.3.3.3`, secret: `short` })).toEqual({ ok: false, message: NOT_VALID });
  });

  it(`stops checking after 5 tries per user, even for the right secret`, () => {
    const claim = make();
    for (let i = 0; i < MAX_TRIES; i++) claim.check({ userId: `a`, address: `10.0.0.${i}`, secret: `nope` });
    expect(claim.check({ userId: `a`, address: `10.0.0.99`, secret: `abcdefgh12345678` })).toEqual({ ok: false, message: TOO_MANY });
    expect(claim.check({ userId: `other`, address: `10.0.0.100`, secret: `abcdefgh12345678` }).ok).toBe(true);
  });

  it(`stops after 5 tries per ip across different users`, () => {
    const claim = make();
    for (let i = 0; i < MAX_TRIES; i++) claim.check({ userId: `u${i}`, address: `9.9.9.9`, secret: `nope` });
    expect(claim.check({ userId: `fresh`, address: `9.9.9.9`, secret: `abcdefgh12345678` })).toEqual({ ok: false, message: TOO_MANY });
  });

  it(`lets them try again once the window has passed`, () => {
    const claim = make();
    for (let i = 0; i < MAX_TRIES; i++) claim.check({ userId: `a`, address: `1.1.1.1`, secret: `nope` });
    time += WINDOW_MS - 1;
    expect(claim.check({ userId: `a`, address: `1.1.1.1`, secret: `nope` }).message).toBe(TOO_MANY);
    time += 2;
    expect(claim.check({ userId: `a`, address: `1.1.1.1`, secret: `abcdefgh12345678` }).ok).toBe(true);
  });
});

describe(`the secret and /api/party`, () => {
  it(`never appears in the party json`, async () => {
    const secret = loadHostSecret({ dir, env: {} });
    const party = createParty({ getAddress: () => `192.168.1.9`, publicUrl: ``, port: 5173, name: `Friday` });
    createHostSecret({ secret, getJoinUrl: party.joinUrl });
    const app = express();
    app.use(`/api`, partyroutes(party));
    const server = await new Promise(resolve => {
      const s = app.listen(0, () => resolve(s));
    });
    const text = await (await fetch(`http://127.0.0.1:${server.address().port}/api/party`)).text();
    server.close();
    expect(text).not.toContain(secret);
    expect(text).not.toContain(`/host/`);
  });
});
