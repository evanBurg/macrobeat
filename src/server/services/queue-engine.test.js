import { describe, it, expect, beforeEach } from "vitest";
import { QueueEngine } from "./queue-engine.js";

const t = n => ({ ID: `id${n}`, Type: "youtube", Name: `Song ${n}` });
const names = e => e.items.map(i => i.track.Name);

let e;
beforeEach(() => {
  let n = 0;
  e = new QueueEngine({ idGenerator: () => `q${++n}`, now: () => 1000, random: () => 0.5 });
});

describe("QueueEngine", () => {
  it("starts empty with index -1", () => {
    expect(e.current).toBeNull();
    expect(e.index).toBe(-1);
  });

  it("add makes the first item current and stamps queueId/addedBy/addedAt", () => {
    const item = e.add(t(1), "user-a");
    expect(item).toEqual({ queueId: "q1", track: t(1), addedBy: "user-a", addedAt: 1000 });
    expect(e.current).toBe(item);
    e.add(t(2), "user-b");
    expect(e.index).toBe(0);
    expect(e.length).toBe(2);
  });

  it("emits change events", () => {
    const events = [];
    e.on("change", ev => events.push(ev.type));
    e.add(t(1));
    e.cycleRepeat();
    expect(events).toEqual(["add", "repeat"]);
  });

  it("allows the same song several times with distinct queueIds", () => {
    e.addMany([t(1), t(1), t(1)]);
    expect(new Set(e.items.map(i => i.queueId)).size).toBe(3);
  });

  it("remove deletes only the chosen copy of a duplicated song", () => {
    const [a, b, c] = e.addMany([t(1), t(1), t(2)]);
    e.remove(b.queueId);
    expect(e.items).toEqual([a, c]);
  });

  it("removing an earlier item shifts the current index", () => {
    const [a, , c] = e.addMany([t(1), t(2), t(3)]);
    e.jumpTo(c.queueId);
    expect(e.index).toBe(2);
    const res = e.remove(a.queueId);
    expect(res.wasCurrent).toBe(false);
    expect(e.index).toBe(1);
    expect(e.current).toBe(c);
  });

  it("removing the current item makes the next one current", () => {
    const [a, b, c] = e.addMany([t(1), t(2), t(3)]);
    const res = e.remove(a.queueId);
    expect(res.wasCurrent).toBe(true);
    expect(e.current).toBe(b);
    e.jumpTo(c.queueId);
    e.remove(c.queueId);
    expect(e.current).toBe(b);
  });

  it("removing the last remaining item resets to empty; unknown ids are a no-op", () => {
    const a = e.add(t(1));
    expect(e.remove("nope")).toBeNull();
    e.remove(a.queueId);
    expect(e.index).toBe(-1);
    expect(e.current).toBeNull();
  });

  it("playNext inserts after the current item in order", () => {
    e.addMany([t(1), t(2)]);
    e.playNextMany([t(3), t(4)]);
    expect(names(e)).toEqual(["Song 1", "Song 3", "Song 4", "Song 2"]);
    e.playNext(t(5));
    expect(names(e)).toEqual(["Song 1", "Song 5", "Song 3", "Song 4", "Song 2"]);
  });

  it("playNext on an empty queue makes it current", () => {
    e.playNext(t(1));
    expect(e.index).toBe(0);
  });

  it("reorder keeps the current item current", () => {
    const [a, b, c] = e.addMany([t(1), t(2), t(3)]);
    e.jumpTo(b.queueId);
    e.reorder([c.queueId, b.queueId, a.queueId]);
    expect(names(e)).toEqual(["Song 3", "Song 2", "Song 1"]);
    expect(e.current).toBe(b);
    expect(e.index).toBe(1);
  });

  it("reorder accepts item objects, ignores unknown ids and keeps unmentioned items", () => {
    const [a, b, c] = e.addMany([t(1), t(2), t(3)]);
    e.reorder([{ queueId: c.queueId }, { queueId: "ghost" }, a]);
    expect(e.items).toEqual([c, a, b]);
    expect(e.current).toBe(a);
  });

  it("reorder from a phone that only sees recent history keeps older played songs in front", () => {
    const [a, b, c, d] = e.addMany([t(1), t(2), t(3), t(4)]);
    e.jumpTo(c.queueId);
    e.reorder([b, d, c]);
    expect(e.items).toEqual([a, b, d, c]);
    expect(e.current).toBe(c);
  });

  it("window keeps a few played songs and everything upcoming", () => {
    const items = e.addMany([t(1), t(2), t(3), t(4), t(5)]);
    e.jumpTo(items[3].queueId);
    expect(e.window(1)).toEqual({ items: items.slice(2), index: 1 });
    expect(e.window(10)).toEqual({ items, index: 3 });
    expect(new QueueEngine().window(5)).toEqual({ items: [], index: -1 });
  });

  it("shuffle keeps the current item first without dropping or duplicating", () => {
    const items = e.addMany([t(1), t(2), t(3), t(4), t(5)]);
    e.jumpTo(items[2].queueId);
    e.shuffle();
    expect(e.index).toBe(0);
    expect(e.current).toBe(items[2]);
    expect(e.length).toBe(5);
    expect(new Set(e.items.map(i => i.queueId)).size).toBe(5);
  });

  it("shuffle with duplicate songs keeps every copy", () => {
    e.addMany([t(1), t(1), t(1), t(2)]);
    e.shuffle();
    expect(e.length).toBe(4);
  });

  it("repeat cycles off -> queue -> song -> off", () => {
    expect(e.repeat).toBe(false);
    expect(e.cycleRepeat()).toBe("queue");
    expect(e.cycleRepeat()).toBe("song");
    expect(e.cycleRepeat()).toBe(false);
  });

  it("next/prev move within bounds and return null at the edges", () => {
    e.addMany([t(1), t(2)]);
    expect(e.prev()).toBeNull();
    expect(e.next().track.Name).toBe("Song 2");
    expect(e.next()).toBeNull();
    expect(e.prev().track.Name).toBe("Song 1");
  });

  it("next wraps when repeating the queue", () => {
    e.addMany([t(1), t(2)]);
    e.jumpTo("q2");
    e.cycleRepeat();
    expect(e.next().track.Name).toBe("Song 1");
  });

  it("advance: off stops at the end, queue wraps, song replays", () => {
    e.addMany([t(1), t(2)]);
    expect(e.advance().item.track.Name).toBe("Song 2");
    expect(e.advance()).toBeNull();
    e.cycleRepeat();
    expect(e.advance()).toEqual({ item: e.items[0], replay: false });
    e.cycleRepeat();
    const r = e.advance();
    expect(r.replay).toBe(true);
    expect(r.item).toBe(e.items[0]);
  });

  it("jumpTo selects by queueId", () => {
    e.addMany([t(1), t(2), t(3)]);
    expect(e.jumpTo("q3").track.Name).toBe("Song 3");
    expect(e.jumpTo("ghost")).toBeNull();
    expect(e.index).toBe(2);
  });

  it("upcoming returns the next items after current", () => {
    e.addMany([t(1), t(2), t(3), t(4)]);
    expect(e.upcoming(2).map(i => i.track.Name)).toEqual(["Song 2", "Song 3"]);
  });
});

describe(`updateTrack`, () => {
  it(`merges fields into one item and announces the change`, () => {
    const engine = new QueueEngine();
    const [a, b] = engine.addMany([{ ID: `1`, Name: `Raw (Official Video)` }, { ID: `2`, Name: `Other` }]);
    const changes = [];
    engine.on(`change`, change => changes.push(change.type));
    expect(engine.updateTrack(a.queueId, { Name: `Raw`, Image: `sq.jpg` })).toBe(a);
    expect(engine.items[0].track).toEqual({ ID: `1`, Name: `Raw`, Image: `sq.jpg` });
    expect(engine.items[1]).toBe(b);
    expect(changes).toEqual([`update`]);
  });

  it(`ignores items that are gone`, () => {
    const engine = new QueueEngine();
    expect(engine.updateTrack(`missing`, { Name: `x` })).toBeNull();
  });
});

describe(`moveNext`, () => {
  const setup = () => {
    let n = 0;
    const engine = new QueueEngine({ idGenerator: () => `q${++n}` });
    engine.addMany([{ ID: `a` }, { ID: `b` }, { ID: `c` }, { ID: `d` }]);
    return engine;
  };
  const ids = engine => engine.items.map(it => it.track.ID).join(``);

  it(`moves a later song to play next without duplicating it`, () => {
    const engine = setup();
    engine.next();
    expect(engine.moveNext(`q4`).track.ID).toBe(`d`);
    expect(ids(engine)).toBe(`abdc`);
    expect(engine.current.track.ID).toBe(`b`);
  });

  it(`moves an earlier song up and keeps the current song current`, () => {
    const engine = setup();
    engine.jumpTo(`q3`);
    engine.moveNext(`q1`);
    expect(ids(engine)).toBe(`bcad`);
    expect(engine.current.track.ID).toBe(`c`);
  });

  it(`ignores the current song and unknown ids`, () => {
    const engine = setup();
    expect(engine.moveNext(`q1`)).toBe(null);
    expect(engine.moveNext(`nope`)).toBe(null);
    expect(ids(engine)).toBe(`abcd`);
  });

  describe("removeMany", () => {
    beforeEach(() => e.addMany([t(1), t(2), t(3), t(4), t(5)]));

    it("removes the chosen items with one change and keeps the current song playing", () => {
      e.jumpTo("q3");
      const events = [];
      e.on("change", ev => events.push(ev.type));
      const res = e.removeMany(["q1", "q5", "nope"]);
      expect(res.removed.map(i => i.queueId)).toEqual(["q1", "q5"]);
      expect(res.wasCurrent).toBe(false);
      expect(names(e)).toEqual(["Song 2", "Song 3", "Song 4"]);
      expect(e.current.queueId).toBe("q3");
      expect(events).toEqual(["remove"]);
    });

    it("moves on to the next survivor when the current song goes", () => {
      e.jumpTo("q2");
      const res = e.removeMany(["q2", "q3"]);
      expect(res.wasCurrent).toBe(true);
      expect(e.current.queueId).toBe("q4");
    });

    it("lands on the last song when the tail goes, and empties cleanly", () => {
      e.jumpTo("q5");
      e.removeMany(["q4", "q5"]);
      expect(e.current.queueId).toBe("q3");
      e.removeMany(["q1", "q2", "q3"]);
      expect(e.index).toBe(-1);
      expect(e.removeMany(["q1"])).toBeNull();
    });
  });
});

describe(`reassign`, () => {
  it(`hands one person's songs to another`, () => {
    let n = 0;
    const engine = new QueueEngine({ idGenerator: () => `q${++n}` });
    engine.add({ ID: `a` }, `old`);
    engine.add({ ID: `b` }, `other`);
    expect(engine.reassign(`old`, `new`)).toBe(1);
    expect(engine.items.map(item => item.addedBy)).toEqual([`new`, `other`]);
    expect(engine.reassign(`old`, `new`)).toBe(0);
  });
});
