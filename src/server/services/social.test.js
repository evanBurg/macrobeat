import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { setStatus, clearStatus, listStatuses, sweepExpired, poke, resetLimits, STATUS_TTL_MS } from "./social.js";
import { User } from "../models/index.js";
import { resetDb, makeUser, dot } from "./test-helpers.js";

const HOUR = 3600 * 1000;
let host;
let ann;
let bob;

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(1_700_000_000_000);
  resetDb();
  resetLimits();
  host = makeUser(`h`, `host`);
  ann = makeUser(`a`);
  bob = makeUser(`b`);
});
afterEach(() => vi.useRealTimers());

describe(`setStatus`, () => {
  it(`sanitizes the text and replaces the previous status`, () => {
    expect(setStatus(`a`, { text: `  hello \n\t  world\u0007  ` })).toMatchObject({ ok: true, status: { text: `hello world`, drawing: null } });
    setStatus(`a`, { text: `second` });
    expect(listStatuses()).toEqual([expect.objectContaining({ userId: `a`, text: `second`, drawing: null, updatedAt: Date.now() })]);
  });

  it(`takes a drawing on its own or with text`, () => {
    expect(setStatus(`a`, { drawing: dot })).toMatchObject({ ok: true, status: { text: ``, drawing: dot } });
    expect(setStatus(`a`, { text: `hi`, drawing: dot }).ok).toBe(true);
  });

  it(`requires text or a drawing, within limits`, () => {
    expect(setStatus(`a`, {}).ok).toBe(false);
    expect(setStatus(`a`, { text: ` \n ` }).ok).toBe(false);
    expect(setStatus(`a`, null).ok).toBe(false);
    expect(setStatus(`a`, { text: `x`.repeat(41) }).ok).toBe(false);
    expect(setStatus(`a`, { text: `x`.repeat(40) }).ok).toBe(true);
    expect(setStatus(`a`, { text: `hi`, drawing: { w: 1, h: 1, strokes: [] } }).ok).toBe(false);
  });

  it(`expires after 12 hours`, () => {
    setStatus(`a`, { text: `hi` });
    vi.advanceTimersByTime(STATUS_TTL_MS - 1);
    expect(listStatuses()).toHaveLength(1);
    vi.advanceTimersByTime(1);
    expect(listStatuses()).toEqual([]);
    expect(sweepExpired()).toEqual([`a`]);
    expect(sweepExpired()).toEqual([]);
  });

  it(`hides banned users' statuses`, () => {
    setStatus(`a`, { text: `hi` });
    User.setBanned(`a`, true);
    expect(listStatuses()).toEqual([]);
  });

  it(`allows 10 sets per 10 minutes per user`, () => {
    for (let i = 0; i < 10; i++) expect(setStatus(`a`, { text: `s${i}` }).ok).toBe(true);
    expect(setStatus(`a`, { text: `late` }).ok).toBe(false);
    expect(setStatus(`b`, { text: `fine` }).ok).toBe(true);
    vi.advanceTimersByTime(10 * 60 * 1000 + 1);
    expect(setStatus(`a`, { text: `again` }).ok).toBe(true);
  });

  it(`doesn't spend the limit on invalid statuses`, () => {
    for (let i = 0; i < 20; i++) setStatus(`a`, { text: `` });
    expect(setStatus(`a`, { text: `ok` }).ok).toBe(true);
  });
});

describe(`clearStatus`, () => {
  it(`clears your own`, () => {
    setStatus(`a`, { text: `hi` });
    expect(clearStatus(ann)).toEqual({ ok: true, userId: `a`, cleared: true });
    expect(clearStatus(ann)).toMatchObject({ ok: true, cleared: false });
  });

  it(`lets hosts, and only hosts, clear someone else's`, () => {
    setStatus(`a`, { text: `hi` });
    expect(clearStatus(bob, `a`)).toMatchObject({ ok: false });
    expect(listStatuses()).toHaveLength(1);
    expect(clearStatus(host, `a`)).toEqual({ ok: true, userId: `a`, cleared: true });
    expect(listStatuses()).toEqual([]);
  });
});

describe(`poke`, () => {
  it(`finds the target and refuses yourself, strangers and the banned`, () => {
    expect(poke(`a`, `b`)).toEqual({ ok: true, to: `b` });
    expect(poke(`a`, `a`).ok).toBe(false);
    expect(poke(`a`, `nobody`).ok).toBe(false);
    expect(poke(`a`, 5).ok).toBe(false);
    User.setBanned(`h`, true);
    expect(poke(`a`, `h`).ok).toBe(false);
  });

  it(`allows one poke per sender-target pair every 30 seconds`, () => {
    expect(poke(`a`, `b`).ok).toBe(true);
    expect(poke(`a`, `b`).ok).toBe(false);
    expect(poke(`a`, `h`).ok).toBe(true);
    expect(poke(`b`, `a`).ok).toBe(true);
    vi.advanceTimersByTime(30_001);
    expect(poke(`a`, `b`).ok).toBe(true);
  });

  it(`allows 20 pokes per sender per hour`, () => {
    for (let i = 0; i < 20; i++) {
      makeUser(`t${i}`);
      expect(poke(`a`, `t${i}`).ok).toBe(true);
    }
    expect(poke(`a`, `b`).ok).toBe(false);
    vi.advanceTimersByTime(HOUR + 1);
    expect(poke(`a`, `b`).ok).toBe(true);
  });

  it(`doesn't spend the hourly limit on a blocked repeat poke`, () => {
    poke(`a`, `b`);
    for (let i = 0; i < 30; i++) poke(`a`, `b`);
    vi.advanceTimersByTime(30_001);
    expect(poke(`a`, `b`).ok).toBe(true);
  });
});
