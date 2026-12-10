import { describe, it, expect, beforeEach, vi } from "vitest";
import { db } from "../models/db.js";
import { HistoryRecorder } from "./play-history.js";
import { QueueEngine } from "./queue-engine.js";
import { Playback } from "./playback.js";

const track = (n, Length = 200) => ({ ID: `id${n}`, Type: `youtube`, Name: `Song ${n}`, Artist: `Artist`, Album: `Album`, Image: null, Length });
const item = (n, queueId = `q${n}`, Length) => ({ queueId, track: track(n, Length), addedBy: `user-a`, addedAt: 0 });
const rows = () => db.prepare(`SELECT * FROM play_history ORDER BY id`).all().map(row => ({ ...row }));

let clock;
let hooks;
let recorder;

beforeEach(() => {
  db.exec(`DELETE FROM play_history`);
  clock = 1000000;
  hooks = { onChange: vi.fn(), onLibraryChange: vi.fn(), saveSong: vi.fn(), enrich: vi.fn() };
  recorder = new HistoryRecorder({ now: () => clock, ...hooks, enrich: hooks.enrich });
});

describe(`HistoryRecorder`, () => {
  it(`records a completed play`, () => {
    const song = item(1);
    recorder.progress(song, 0, 200000);
    clock += 60000;
    recorder.progress(song, 60000, 200000);
    recorder.finish(`completed`, song);
    expect(rows()).toEqual([
      expect.objectContaining({
        queue_id: `q1`,
        track_key: `youtube:id1`,
        added_by: `user-a`,
        started_at: 1000000,
        played_ms: 200000,
        duration_ms: 200000,
        completed: 1,
        skipped: 0
      })
    ]);
    expect(JSON.parse(rows()[0].track_json)).toMatchObject({ Name: `Song 1` });
    expect(hooks.onChange).toHaveBeenCalledTimes(2);
  });

  it(`records a skip with the furthest position, ignoring seeks back`, () => {
    const song = item(1);
    [10000, 20000, 12000, 15000].forEach(ms => recorder.progress(song, ms, 200000));
    recorder.finish(`skipped`);
    expect(rows()[0]).toMatchObject({ played_ms: 20000, completed: 0, skipped: 1 });
  });

  it(`finishes the open play when another track starts`, () => {
    recorder.progress(item(1), 8000, 200000);
    recorder.progress(item(2), 1000, 200000);
    expect(rows().map(row => [row.queue_id, row.skipped])).toEqual([[`q1`, 1]]);
  });

  it(`counts a repeat-song replay as a new play`, () => {
    const song = item(1);
    recorder.progress(song, 10000, 200000);
    recorder.finish(`completed`, song);
    clock += 200000;
    recorder.progress(song, 10000, 200000);
    recorder.finish(`completed`, song);
    expect(rows().map(row => row.started_at)).toEqual([1000000, 1200000]);
  });

  it(`ignores plays shorter than 5 s`, () => {
    recorder.progress(item(1), 4000, 200000);
    recorder.finish(`skipped`);
    recorder.finish(`skipped`);
    expect(rows()).toEqual([]);
    expect(hooks.onChange).not.toHaveBeenCalled();
  });

  it(`records an ended track that never reported a position`, () => {
    recorder.finish(`completed`, item(1));
    expect(rows()[0]).toMatchObject({ played_ms: 200000, completed: 1 });
  });

  it(`adds the song to the library once, after min(30 s, half its length)`, () => {
    const song = item(1);
    recorder.progress(song, 29000, 200000);
    expect(hooks.saveSong).not.toHaveBeenCalled();
    recorder.progress(song, 30000, 200000);
    recorder.progress(song, 31000, 200000);
    recorder.finish(`completed`, song);
    expect(hooks.saveSong).toHaveBeenCalledTimes(1);
    expect(hooks.saveSong).toHaveBeenCalledWith(expect.objectContaining({ id: `id1`, source: `youtube`, title: `Song 1` }), `user-a`);
    expect(hooks.enrich).toHaveBeenCalledTimes(1);
    expect(hooks.onLibraryChange).toHaveBeenCalledTimes(1);
  });

  it(`uses half the length for short songs and saves again for a replay`, () => {
    const song = item(1, `q1`, 40);
    recorder.progress(song, 19000, 40000);
    expect(hooks.saveSong).not.toHaveBeenCalled();
    recorder.progress(song, 20000, 40000);
    recorder.finish(`completed`, song);
    recorder.progress(song, 21000, 40000);
    expect(hooks.saveSong).toHaveBeenCalledTimes(2);
  });

  it(`does not add songs that were barely played`, () => {
    recorder.progress(item(1), 10000, 200000);
    recorder.finish(`skipped`);
    expect(hooks.saveSong).not.toHaveBeenCalled();
  });
});

describe(`Playback hooks`, () => {
  const setup = () => {
    let n = 0;
    const engine = new QueueEngine({ idGenerator: () => `q${++n}` });
    const cache = { ensure: async () => ({ key: `k` }), resolve: async () => ({ key: `k` }), setPinned: () => {}, prefetch: () => {} };
    const playback = new Playback({ engine, cache, history: recorder, now: () => clock });
    const socket = { id: `s1`, emit: () => {} };
    playback.registerSpeaker(socket, `Speaker`);
    return { engine, playback };
  };
  const loaded = () => new Promise(resolve => setTimeout(resolve, 0));

  it(`records progress, completion, skips and removal`, async () => {
    const { engine, playback } = setup();
    const added = engine.addMany([track(1), track(2), track(3)], `user-a`);
    playback.afterAdd(added);
    await loaded();
    playback.onPosition(`s1`, { positionMs: 10000, durationMs: 200000, queueId: `q1` });
    playback.onEnded(`s1`, { queueId: `q1` });
    await loaded();
    playback.onPosition(`s1`, { positionMs: 7000, durationMs: 200000, queueId: `q2` });
    playback.next();
    await loaded();
    playback.onPosition(`s1`, { positionMs: 9000, durationMs: 200000, queueId: `q3` });
    playback.afterRemove(engine.remove(`q3`));
    expect(rows().map(row => [row.queue_id, row.completed, row.skipped])).toEqual([
      [`q1`, 1, 0],
      [`q2`, 0, 1],
      [`q3`, 0, 1]
    ]);
  });

  it(`does not open a play for position reports while paused`, async () => {
    const { engine, playback } = setup();
    playback.afterAdd(engine.addMany([track(1)], `user-a`));
    await loaded();
    playback.pause();
    playback.onPosition(`s1`, { positionMs: 10000, durationMs: 200000, queueId: `q1` });
    playback.clear();
    expect(rows()).toEqual([]);
  });
});
