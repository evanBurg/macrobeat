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
let time;
const titles = () => engine.items.map(i => i.track.Name);

beforeEach(() => {
  let n = 0;
  engine = new QueueEngine({ idGenerator: () => `q${++n}` });
  time = 0;
  flags = { blockDuplicates: true, fairQueue: false, playNextLimit: false, playNextLimitCount: 2, playNextLimitMinutes: 30 };
  intake = createIntake({ engine, settings: { get: key => flags[key] }, nameOf, now: () => time });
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

  it(`applies to hosts too`, () => {
    intake.add(ann, [track(10), track(11)]);
    intake.add(host, [track(30)]);
    expect(titles()).toEqual([`Song 1`, `Song 2`, `Song 10`, `Song 30`, `Song 11`]);
  });

  it(`still lets hosts add duplicates`, () => {
    intake.add(ann, [track(10)]);
    expect(intake.add(host, [track(10)]).items).toHaveLength(1);
  });

  it(`lets guests' play next bypass it`, () => {
    intake.add(ann, [track(10)]);
    intake.playNext(bob, [track(20)]);
    expect(titles().slice(0, 4)).toEqual([`Song 1`, `Song 20`, `Song 2`, `Song 10`]);
  });
});

describe(`play next limit`, () => {
  const MIN = 60 * 1000;

  beforeEach(() => {
    flags.playNextLimit = true;
  });

  it(`refuses a guest past the count with a friendly message`, () => {
    expect(intake.playNext(ann, [track(10)]).items).toHaveLength(1);
    expect(intake.playNext(ann, [track(11)]).items).toHaveLength(1);
    const result = intake.playNext(ann, [track(12)]);
    expect(result).toEqual({ items: [], duplicates: [], limited: `You can Play Next 2 songs every 30 minutes. Try Add to queue instead` });
    expect(titles()).not.toContain(`Song 12`);
  });

  it(`counts per guest`, () => {
    intake.playNext(ann, [track(10)]);
    intake.playNext(ann, [track(11)]);
    expect(intake.playNext(bob, [track(12)]).items).toHaveLength(1);
  });

  it(`frees a use once it slides out of the window`, () => {
    intake.playNext(ann, [track(10)]);
    time = 10 * MIN;
    intake.playNext(ann, [track(11)]);
    time = 29 * MIN;
    expect(intake.playNext(ann, [track(12)]).limited).toBeTruthy();
    time = 30 * MIN + 1;
    expect(intake.playNext(ann, [track(12)]).items).toHaveLength(1);
    expect(intake.playNext(ann, [track(13)]).limited).toBeTruthy();
  });

  it(`counts a batch as one use`, () => {
    expect(intake.playNext(ann, [track(10), track(11), track(12)]).items).toHaveLength(3);
    expect(intake.playNext(ann, [track(13)]).items).toHaveLength(1);
    expect(intake.playNext(ann, [track(14)]).limited).toBeTruthy();
  });

  it(`does not count a use that added nothing`, () => {
    expect(intake.playNext(ann, [track(2)]).duplicates).toHaveLength(1);
    expect(intake.playNext(ann, [track(2)]).duplicates).toHaveLength(1);
    expect(intake.playNext(ann, [track(10)]).items).toHaveLength(1);
    expect(intake.playNext(ann, [track(11)]).items).toHaveLength(1);
  });

  it(`never limits hosts, and add to queue is never limited`, () => {
    [10, 11, 12, 13].forEach(n => expect(intake.playNext(host, [track(n)]).items).toHaveLength(1));
    intake.playNext(ann, [track(20)]);
    intake.playNext(ann, [track(21)]);
    expect(intake.add(ann, [track(22)]).items).toHaveLength(1);
  });

  it(`follows the current setting values and singular wording`, () => {
    flags.playNextLimitCount = 1;
    flags.playNextLimitMinutes = 5;
    intake.playNext(ann, [track(10)]);
    expect(intake.playNext(ann, [track(11)]).limited).toBe(`You can Play Next 1 song every 5 minutes. Try Add to queue instead`);
  });

  it(`does nothing when the setting is off`, () => {
    flags.playNextLimit = false;
    [10, 11, 12].forEach(n => expect(intake.playNext(ann, [track(n)]).items).toHaveLength(1));
  });
});
