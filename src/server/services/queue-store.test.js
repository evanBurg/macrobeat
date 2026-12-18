import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { db } from "../models/db.js";
import { QueueEngine } from "./queue-engine.js";
import { Playback } from "./playback.js";
import { HistoryRecorder } from "./play-history.js";
import { createQueueStore } from "./queue-store.js";
import { track } from "./test-helpers.js";

// A fixed clock, so a playing position doesn't drift between saving and checking
const make = () => {
  const engine = new QueueEngine();
  const cache = { ensure: vi.fn(), resolve: vi.fn(() => Promise.resolve({ key: `k` })), prefetch: vi.fn(), setPinned: vi.fn() };
  const history = { progress: vi.fn(), finish: vi.fn() };
  const player = new Playback({ engine, cache, history, now: () => 1000 });
  return { engine, cache, history, player, store: createQueueStore({ engine, player }) };
};

beforeEach(() => db.exec(`DELETE FROM queue_state`));
afterEach(() => vi.useRealTimers());

describe(`queue store`, () => {
  it(`round-trips items, index, repeat, position and volume`, () => {
    const a = make();
    const added = a.engine.addMany([track(1), track(2), track(3)], `ann`);
    a.engine.jumpTo(added[1].queueId);
    a.engine.cycleRepeat();
    a.player.volume = 40;
    a.player.status = `paused`;
    a.player._setPosition(12345);
    a.store.flush();

    const b = make();
    expect(b.store.restore()).toBe(true);
    expect(b.engine.items).toEqual(a.engine.items);
    expect(b.engine.items.map(it => it.queueId)).toEqual(added.map(it => it.queueId));
    expect(b.engine.index).toBe(1);
    expect(b.engine.repeat).toBe(`queue`);
    expect(b.player.volume).toBe(40);
    expect(b.player.positionMs).toBe(12345);
  });

  it(`restores playback paused at the saved position without playing or recording history`, () => {
    const a = make();
    a.engine.addMany([track(1), track(2)], `ann`);
    a.player.status = `playing`;
    a.player._setPosition(30000);
    a.store.flush();

    const b = make();
    b.store.restore();
    expect(b.player.state()).toMatchObject({ status: `paused`, playing: false, positionMs: 30000, durationMs: 200000 });
    expect(b.cache.ensure).not.toHaveBeenCalled();
    expect(b.cache.prefetch).toHaveBeenCalled();
    b.player.afterAdd(b.engine.addMany([track(3)], `bob`));
    expect(b.player.status).toBe(`paused`);
    expect(b.history.progress).not.toHaveBeenCalled();
    expect(b.history.finish).not.toHaveBeenCalled();
  });

  it(`loads the restored song when play is pressed or a speaker registers`, () => {
    const a = make();
    a.engine.addMany([track(1)], `ann`);
    a.store.flush();

    const b = make();
    b.store.restore();
    b.player._load = vi.fn();
    b.player.resume();
    expect(b.player._load).toHaveBeenCalledWith(0, true);

    const c = make();
    c.store.restore();
    c.player._load = vi.fn();
    c.player.registerSpeaker({ id: `s`, emit: vi.fn() }, `TV`);
    expect(c.player._load).toHaveBeenCalledWith(0, false);
  });

  it(`starts playing again after a restart when it was playing`, () => {
    const a = make();
    a.engine.addMany([track(1)], `ann`);
    a.player.status = `playing`;
    a.player._setPosition(30000);
    a.store.flush();

    const b = make();
    b.store.restore();
    expect(b.player.state()).toMatchObject({ status: `paused`, positionMs: 30000 });
    expect(b.player.wantPlay).toBe(true);
    b.player._load = vi.fn();
    b.player.registerSpeaker({ id: `s`, emit: vi.fn() }, `TV`);
    expect(b.player._load).toHaveBeenCalledWith(30000, true);
  });

  it(`keeps a paused queue paused after a restart`, () => {
    const a = make();
    a.engine.addMany([track(1)], `ann`);
    a.player.status = `playing`;
    a.player.pause();
    a.store.flush();

    const b = make();
    b.store.restore();
    expect(b.player.wantPlay).toBe(false);
    b.player._load = vi.fn();
    b.player.registerSpeaker({ id: `s`, emit: vi.fn() }, `TV`);
    expect(b.player._load).toHaveBeenCalledWith(expect.any(Number), false);
  });

  it(`keeps a restart still waiting for its speaker playing on the next restart`, () => {
    const a = make();
    a.engine.addMany([track(1)], `ann`);
    a.player.status = `playing`;
    a.store.flush();
    const b = make();
    b.store.restore();
    b.store.flush();
    const c = make();
    c.store.restore();
    expect(c.player.wantPlay).toBe(true);
  });

  it(`restores saves from before the playing flag paused`, () => {
    db.prepare(`INSERT OR REPLACE INTO queue_state (id, items_json, current_index, repeat, updated_at) VALUES (1, ?, 0, 'off', 0)`).run(
      JSON.stringify([{ queueId: `q1`, track: track(1), addedBy: `ann` }])
    );
    const { player, store } = make();
    expect(store.restore()).toBe(true);
    expect(player.state()).toMatchObject({ status: `paused`, playing: false });
    expect(player.wantPlay).toBe(false);
  });

  it(`does not open a history play for the restored song`, () => {
    const a = make();
    a.engine.addMany([track(1)], `ann`);
    a.store.flush();
    const b = make();
    b.store.restore();
    const recorder = new HistoryRecorder({ saveSong: vi.fn(), enrich: vi.fn() });
    b.player.history = recorder;
    b.player.onPosition(`nobody`, { positionMs: 5000 });
    expect(recorder.open).toBeNull();
  });

  it(`debounces saves to one per interval`, () => {
    vi.useFakeTimers();
    const { engine } = make();
    const save = vi.fn();
    const debounced = createQueueStore({ engine, player: { status: `idle`, volume: 100, getPositionMs: () => 0, wantsToPlay: () => false }, model: { save, load: vi.fn() } });
    debounced.schedule();
    debounced.schedule();
    vi.advanceTimersByTime(1999);
    expect(save).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(save).toHaveBeenCalledTimes(1);
    debounced.schedule();
    vi.advanceTimersByTime(2000);
    expect(save).toHaveBeenCalledTimes(2);
    debounced.schedule();
    debounced.flush();
    expect(save).toHaveBeenCalledTimes(3);
    vi.advanceTimersByTime(5000);
    expect(save).toHaveBeenCalledTimes(3);
  });

  it(`starts empty when the saved row is corrupted`, () => {
    const insert = itemsJson =>
      db.prepare(`INSERT OR REPLACE INTO queue_state (id, items_json, current_index, repeat, updated_at) VALUES (1, ?, 0, 'off', 0)`).run(itemsJson);
    vi.spyOn(console, `log`).mockImplementation(() => {});
    [`{not json`, `{"a":1}`, `[{"queueId":1}]`].forEach(json => {
      insert(json);
      const { engine, player, store } = make();
      expect(store.restore()).toBe(false);
      expect(engine.items).toEqual([]);
      expect(player.status).toBe(`idle`);
    });
    insert(`[]`);
    db.exec(`UPDATE queue_state SET repeat = 'bogus'`);
    expect(make().store.restore()).toBe(false);
    vi.restoreAllMocks();
  });

  it(`saves and restores an empty queue`, () => {
    const a = make();
    a.engine.addMany([track(1)], `ann`);
    a.store.flush();
    a.engine.clear();
    a.store.flush();
    const b = make();
    expect(b.store.restore()).toBe(false);
    expect(b.engine.items).toEqual([]);
    expect(b.engine.index).toBe(-1);
    expect(b.player.status).toBe(`idle`);
  });

  it(`starts fresh when nothing was saved`, () => {
    expect(make().store.restore()).toBe(false);
  });
});
