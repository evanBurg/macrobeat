import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { send, remove, timeline, unreadCount, markRead, startFresh, prune, audience, resetLimits, KEEP_MS } from "./chat.js";
import { User } from "../models/index.js";
import { resetDb, makeUser, dot } from "./test-helpers.js";

let host;
let ann;
let bob;
let cat;

const ids = userId => timeline(userId).items.map(m => m.text);

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(1_700_000_000_000);
  resetDb();
  resetLimits();
  host = makeUser(`h`, `host`);
  ann = makeUser(`a`);
  bob = makeUser(`b`);
  cat = makeUser(`c`);
});
afterEach(() => vi.useRealTimers());

const say = (user, data) => {
  vi.advanceTimersByTime(5);
  return send(user, data);
};

describe(`send`, () => {
  it(`creates a room message with a clean shape`, () => {
    const result = say(ann, { text: `  hello\n\n\n\nthere  `, drawing: dot });
    expect(result).toMatchObject({
      ok: true,
      message: { id: expect.any(Number), from: `a`, to: null, text: `hello\n\nthere`, drawing: dot, createdAt: Date.now() }
    });
    expect(audience(result.message)).toBeNull();
  });

  it(`makes a whisper when to is set, and limits it to the pair`, () => {
    const { message } = say(ann, { to: `b`, text: `psst` });
    expect(message.to).toBe(`b`);
    expect(audience(message)).toEqual([`a`, `b`]);
  });

  it(`validates the recipient and the content`, () => {
    expect(say(ann, { to: `a`, text: `me` }).ok).toBe(false);
    expect(say(ann, { to: `nobody`, text: `hi` }).ok).toBe(false);
    expect(say(ann, { to: 5, text: `hi` }).ok).toBe(false);
    User.setBanned(`b`, true);
    expect(say(ann, { to: `b`, text: `hi` }).ok).toBe(false);
    expect(say(ann, {}).ok).toBe(false);
    expect(say(ann, { text: `x`.repeat(501) }).ok).toBe(false);
    expect(say(ann, { text: `x`.repeat(500) }).ok).toBe(true);
    expect(say(ann, { text: `hi`, drawing: { w: 256, h: 128, strokes: [{ c: 9, s: 1, p: [0, 0] }] } }).ok).toBe(false);
    expect(say(ann, { drawing: dot }).ok).toBe(true);
  });

  it(`refuses banned senders`, () => {
    User.setBanned(`a`, true);
    expect(say(User.findUser(`a`), { text: `hi` }).ok).toBe(false);
  });

  it(`gives every message a later timestamp than the last, even in the same millisecond`, () => {
    const first = send(ann, { text: `1` }).message;
    const second = send(bob, { text: `2` }).message;
    expect(second.createdAt).toBeGreaterThan(first.createdAt);
  });

  it(`allows 8 messages per 10 seconds per user`, () => {
    for (let i = 0; i < 8; i++) expect(send(ann, { text: `m${i}` }).ok).toBe(true);
    expect(send(ann, { text: `late` })).toMatchObject({ ok: false });
    expect(send(bob, { text: `fine` }).ok).toBe(true);
    vi.advanceTimersByTime(10_001);
    expect(send(ann, { text: `again` }).ok).toBe(true);
  });
});

describe(`timeline`, () => {
  beforeEach(() => {
    say(ann, { text: `1 room` });
    say(ann, { to: `b`, text: `2 a>b` });
    say(bob, { text: `3 room` });
    say(bob, { to: `a`, text: `4 b>a` });
    say(cat, { to: `h`, text: `5 c>h` });
    say(host, { text: `6 room` });
  });

  it(`interleaves room messages and your whispers by time, oldest first`, () => {
    expect(ids(`a`)).toEqual([`1 room`, `2 a>b`, `3 room`, `4 b>a`, `6 room`]);
    expect(ids(`b`)).toEqual([`1 room`, `2 a>b`, `3 room`, `4 b>a`, `6 room`]);
  });

  it(`never shows a whisper to anyone else`, () => {
    expect(ids(`c`)).toEqual([`1 room`, `3 room`, `5 c>h`, `6 room`]);
    expect(ids(`h`)).toEqual([`1 room`, `3 room`, `5 c>h`, `6 room`]);
    expect(ids(`nobody`)).toEqual([`1 room`, `3 room`, `6 room`]);
  });

  it(`says how far you have read`, () => {
    expect(timeline(`a`).readUpTo).toBe(0);
    markRead(`a`, { upTo: 1234 });
    expect(timeline(`a`).readUpTo).toBe(1234);
  });

  it(`pages across the merged timeline`, () => {
    const first = timeline(`a`, { limit: 2 });
    expect(first.items.map(m => m.text)).toEqual([`4 b>a`, `6 room`]);
    expect(first.nextBefore).toBe(first.items[0].createdAt);
    const second = timeline(`a`, { limit: 2, before: first.nextBefore });
    expect(second.items.map(m => m.text)).toEqual([`2 a>b`, `3 room`]);
    const third = timeline(`a`, { limit: 2, before: second.nextBefore });
    expect(third).toMatchObject({ items: [expect.objectContaining({ text: `1 room` })], nextBefore: null });
  });
});

describe(`remove`, () => {
  it(`lets authors delete their own room messages and whispers`, () => {
    const room = say(ann, { text: `room` }).message;
    const whisper = say(ann, { to: `b`, text: `psst` }).message;
    expect(remove(ann, room.id)).toMatchObject({ ok: true, id: room.id, to: null });
    expect(remove(ann, whisper.id)).toMatchObject({ ok: true, to: `b` });
    expect(ids(`a`)).toEqual([]);
  });

  it(`lets hosts delete other people's room messages but not whispers`, () => {
    const room = say(ann, { text: `room` }).message;
    const whisper = say(ann, { to: `b`, text: `psst` }).message;
    expect(remove(host, whisper.id)).toMatchObject({ ok: false });
    expect(remove(host, room.id).ok).toBe(true);
    expect(ids(`b`)).toEqual([`psst`]);
  });

  it(`refuses everyone else, including the whisper's recipient`, () => {
    const room = say(ann, { text: `room` }).message;
    const whisper = say(ann, { to: `b`, text: `psst` }).message;
    expect(remove(bob, room.id).ok).toBe(false);
    expect(remove(bob, whisper.id).ok).toBe(false);
    expect(remove(cat, whisper.id).ok).toBe(false);
    expect(remove(ann, 9999).ok).toBe(false);
    expect(remove(ann, `x`).ok).toBe(false);
  });
});

describe(`unread`, () => {
  it(`counts room messages and whispers to you from others since you last read`, () => {
    say(ann, { text: `room` });
    say(ann, { to: `b`, text: `whisper b` });
    say(ann, { to: `c`, text: `whisper c` });
    say(bob, { text: `mine` });
    expect(unreadCount(`b`)).toBe(2);
    expect(unreadCount(`c`)).toBe(3);
    expect(unreadCount(`a`)).toBe(1);
    const last = timeline(`b`).items.at(-1).createdAt;
    markRead(`b`, { upTo: last });
    expect(unreadCount(`b`)).toBe(0);
    say(cat, { text: `new` });
    expect(unreadCount(`b`)).toBe(1);
  });

  it(`never moves the read mark backwards or accepts junk`, () => {
    say(ann, { text: `one` });
    const at = Date.now();
    markRead(`b`, { upTo: at });
    markRead(`b`, { upTo: 1 });
    markRead(`b`, { upTo: `x` });
    markRead(`b`, null);
    expect(unreadCount(`b`)).toBe(0);
  });

  it(`starts someone new with nothing unread, then counts what comes after`, () => {
    say(ann, { text: `before they joined` });
    say(bob, { text: `also before` });
    startFresh(`c`);
    expect(unreadCount(`c`)).toBe(0);
    say(ann, { text: `after` });
    expect(unreadCount(`c`)).toBe(1);
  });

  it(`leaves an empty room alone`, () => {
    startFresh(`c`);
    say(ann, { text: `first` });
    expect(unreadCount(`c`)).toBe(1);
  });
});

describe(`prune`, () => {
  it(`drops messages older than 30 days, whispers included`, () => {
    say(ann, { text: `old` });
    say(ann, { to: `b`, text: `old whisper` });
    vi.advanceTimersByTime(KEEP_MS - 100);
    say(ann, { text: `kept` });
    vi.advanceTimersByTime(1000);
    expect(prune()).toBe(2);
    expect(ids(`b`)).toEqual([`kept`]);
  });
});
