import { describe, it, expect, beforeEach } from "vitest";
import { QueueEngine } from "./queue-engine.js";
import { createIntake } from "./queue-intake.js";
import { duplicateMessage } from "./duplicate-guard.js";
import { track } from "./test-helpers.js";

const host = { unique_id: `h`, user_name: `Hanna`, account_type: `host`, banned: 0 };
const ann = { unique_id: `a`, user_name: `Ann`, account_type: `user`, banned: 0 };
const bob = { unique_id: `b`, user_name: `Bob`, account_type: `user`, banned: 0 };
const names = { h: `Hanna`, a: `Ann`, b: `Bob` };
const nameOf = id => names[id] ?? `Macrobeat`;

let engine;
let flags;
let intake;
const titles = () => engine.items.map(i => i.track.Name);

beforeEach(() => {
  let n = 0;
  engine = new QueueEngine({ idGenerator: () => `q${++n}` });
  flags = { blockDuplicates: true, fairQueue: false };
  intake = createIntake({ engine, settings: { get: key => flags[key] }, nameOf });
  engine.addMany([track(1), track(2)], `h`);
});

describe(`duplicate guard`, () => {
  it(`refuses a guest's song that is already upcoming, naming who added it`, () => {
    intake.add(ann, [track(3)]);
    const result = intake.add(bob, [track(3)]);
    expect(result.items).toEqual([]);
    expect(result.duplicates).toEqual([{ track: track(3), addedBy: `Ann` }]);
    expect(duplicateMessage(result.duplicates, 1)).toBe(`Already in the queue (added by Ann)`);
    expect(engine.length).toBe(3);
  });

  it(`skips duplicates in a multi-add, adds the rest and reports the count`, () => {
    const result = intake.add(bob, [track(2), track(4), track(4), track(5)]);
    expect(result.items.map(i => i.track.Name)).toEqual([`Song 4`, `Song 5`]);
    expect(result.duplicates).toHaveLength(2);
    expect(duplicateMessage(result.duplicates, 4)).toBe(`Skipped 2 already in the queue`);
  });

  it(`does not count the playing song or songs already played`, () => {
    expect(intake.add(ann, [track(1)]).items).toHaveLength(1);
    engine.jumpTo(`q2`);
    expect(intake.add(ann, [track(2)]).items).toHaveLength(1);
  });

  it(`guards play next the same way`, () => {
    expect(intake.playNext(bob, [track(2)]).duplicates).toHaveLength(1);
    expect(intake.playNext(bob, [track(9)]).items).toHaveLength(1);
    expect(titles()[1]).toBe(`Song 9`);
  });

  it(`lets hosts add duplicates`, () => {
    expect(intake.add(host, [track(2)]).items).toHaveLength(1);
    expect(intake.playNext(host, [track(2)]).duplicates).toEqual([]);
  });

  it(`does nothing when the setting is off`, () => {
    flags.blockDuplicates = false;
    expect(intake.add(ann, [track(2)]).items).toHaveLength(1);
  });
});

describe(`fair queue`, () => {
  beforeEach(() => {
    flags.fairQueue = true;
  });

  it(`interleaves guests`, () => {
    intake.add(ann, [track(10), track(11), track(12)]);
    intake.add(bob, [track(20), track(21)]);
    expect(titles()).toEqual([`Song 1`, `Song 2`, `Song 10`, `Song 20`, `Song 11`, `Song 21`, `Song 12`]);
  });

  it(`lets hosts append as usual`, () => {
    intake.add(ann, [track(10), track(11)]);
    intake.add(host, [track(30)]);
    expect(titles().at(-1)).toBe(`Song 30`);
  });

  it(`lets guests' play next bypass it`, () => {
    intake.add(ann, [track(10)]);
    intake.playNext(bob, [track(20)]);
    expect(titles().slice(0, 4)).toEqual([`Song 1`, `Song 20`, `Song 2`, `Song 10`]);
  });
});
