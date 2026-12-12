import { describe, it, expect, beforeEach } from "vitest";
import { QueueEngine } from "./queue-engine.js";

const t = n => ({ ID: `id${n}`, Type: `youtube`, Name: `${n}` });
const order = e => e.items.map(i => i.track.Name).join(` `);
const fair = (e, user, ...names) => e.addFairMany(names.map(t), user);

let e;
beforeEach(() => {
  let n = 0;
  e = new QueueEngine({ idGenerator: () => `q${++n}`, now: () => 1000 });
});

describe(`addFairMany`, () => {
  it(`behaves like a plain add on an empty queue`, () => {
    fair(e, `a`, `a1`, `a2`);
    expect(order(e)).toBe(`a1 a2`);
    expect(e.index).toBe(0);
  });

  it(`never moves the current song or the next one`, () => {
    e.addMany([t(`cur`), t(`nxt`)], `a`);
    fair(e, `b`, `b1`, `b2`);
    expect(order(e)).toBe(`cur nxt b1 b2`);
    fair(e, `c`, `c1`);
    expect(order(e)).toBe(`cur nxt b1 c1 b2`);
  });

  it(`protects the songs after the current index, not after the start of the list`, () => {
    e.addMany([t(`old`), t(`cur`), t(`nxt`), t(`a1`), t(`a2`)], `a`);
    e.jumpTo(`q2`);
    fair(e, `b`, `b1`);
    expect(order(e)).toBe(`old cur nxt a1 b1 a2`);
  });

  it(`interleaves a burst by one person with a later guest`, () => {
    e.addMany([t(`cur`), t(`nxt`)], `h`);
    fair(e, `a`, `a1`, `a2`, `a3`);
    fair(e, `b`, `b1`);
    expect(order(e)).toBe(`cur nxt a1 b1 a2 a3`);
    fair(e, `b`, `b2`);
    expect(order(e)).toBe(`cur nxt a1 b1 a2 b2 a3`);
  });

  it(`round-robins three users adding in bursts`, () => {
    e.addMany([t(`cur`), t(`nxt`)], `h`);
    fair(e, `a`, `a1`, `a2`, `a3`);
    fair(e, `b`, `b1`, `b2`);
    fair(e, `c`, `c1`, `c2`, `c3`);
    expect(order(e)).toBe(`cur nxt a1 b1 c1 a2 b2 c2 a3 c3`);
  });

  it(`keeps each person's own order`, () => {
    e.addMany([t(`cur`), t(`nxt`)], `h`);
    fair(e, `a`, `a1`, `a2`);
    fair(e, `b`, `b1`);
    fair(e, `a`, `a3`);
    const mine = e.items.filter(i => i.addedBy === `a`).map(i => i.track.Name);
    expect(mine).toEqual([`a1`, `a2`, `a3`]);
  });

  it(`appends when the new song's round is the latest`, () => {
    e.addMany([t(`cur`), t(`nxt`)], `h`);
    fair(e, `a`, `a1`);
    fair(e, `b`, `b1`);
    fair(e, `a`, `a2`);
    expect(order(e)).toBe(`cur nxt a1 b1 a2`);
  });

  it(`gives a late guest their turn ahead of a long backlog`, () => {
    e.addMany([t(`cur`), t(`nxt`)], `h`);
    fair(e, `a`, `a1`, `a2`, `a3`, `a4`);
    fair(e, `z`, `z1`);
    expect(order(e)).toBe(`cur nxt a1 z1 a2 a3 a4`);
  });

  it(`leaves plain adds and play-next alone`, () => {
    e.addMany([t(`cur`), t(`nxt`)], `h`);
    fair(e, `a`, `a1`, `a2`);
    e.addMany([t(`h1`)], `h`);
    expect(order(e)).toBe(`cur nxt a1 a2 h1`);
    e.playNextMany([t(`pn`)], `a`);
    expect(order(e)).toBe(`cur pn nxt a1 a2 h1`);
  });

  it(`emits one change and returns the new items`, () => {
    const events = [];
    e.on(`change`, ev => events.push(ev.type));
    const made = fair(e, `a`, `a1`, `a2`);
    expect(made.map(i => i.addedBy)).toEqual([`a`, `a`]);
    expect(events).toEqual([`add`]);
    expect(fair(e, `a`)).toEqual([]);
  });

  it(`inserts before the first later round even when the queue is unsorted (a round-1 song at the tail)`, () => {
    e.addMany([t(`cur`), t(`nxt`)], `h`);
    fair(e, `a`, `a1`, `a2`);
    e.addMany([t(`h1`)], `h`);
    expect(order(e)).toBe(`cur nxt a1 a2 h1`);
    fair(e, `b`, `b1`);
    expect(order(e)).toBe(`cur nxt a1 b1 a2 h1`);
    fair(e, `c`, `c1`);
    expect(order(e)).toBe(`cur nxt a1 b1 c1 a2 h1`);
  });

  it(`keeps guests taking turns after a host appends a single song`, () => {
    e.addMany([t(`cur`), t(`nxt`)], `h`);
    e.addMany([t(`h1`)], `h`);
    fair(e, `a`, `a1`);
    fair(e, `b`, `b1`);
    expect(order(e)).toBe(`cur nxt h1 a1 b1`);
    fair(e, `a`, `a2`);
    fair(e, `b`, `b2`);
    expect(order(e)).toBe(`cur nxt h1 a1 b1 a2 b2`);
  });

  it(`handles several guests taking turns one song at a time`, () => {
    e.addMany([t(`cur`), t(`nxt`)], `h`);
    [`a`, `b`, `c`, `a`, `b`, `a`].forEach((who, i) => fair(e, who, `${who}${i}`));
    expect(order(e)).toBe(`cur nxt a0 b1 c2 a3 b4 a5`);
  });

  it(`interleaves a batch with others without disturbing an unsorted tail`, () => {
    e.addMany([t(`cur`), t(`nxt`)], `h`);
    fair(e, `b`, `b1`, `b2`);
    e.playNextMany([t(`pn`)], `z`);
    e.addMany([t(`h1`)], `h`);
    fair(e, `a`, `a1`, `a2`, `a3`);
    expect(order(e)).toBe(`cur pn nxt b1 a1 b2 h1 a2 a3`);
  });

  it(`counts autoplay songs (null adder) as one person`, () => {
    e.addMany([t(`cur`), t(`nxt`)], `h`);
    e.addMany([t(`r1`), t(`r2`)], null);
    fair(e, `a`, `a1`);
    expect(order(e)).toBe(`cur nxt r1 a1 r2`);
  });

  it(`breaks ties by joining the end of the same round`, () => {
    e.addMany([t(`cur`), t(`nxt`)], `h`);
    fair(e, `a`, `a1`);
    fair(e, `b`, `b1`);
    fair(e, `c`, `c1`);
    expect(order(e)).toBe(`cur nxt a1 b1 c1`);
  });

  it(`appends after only the current song`, () => {
    e.addMany([t(`cur`)], `h`);
    fair(e, `a`, `a1`, `a2`);
    expect(order(e)).toBe(`cur a1 a2`);
    expect(e.index).toBe(0);
  });

  it(`appends behind a current song and its successor when nothing is later`, () => {
    e.addMany([t(`cur`), t(`nxt`)], `h`);
    fair(e, `a`, `a1`);
    expect(order(e)).toBe(`cur nxt a1`);
  });
});
