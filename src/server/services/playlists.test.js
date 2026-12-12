import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import {
  list,
  get,
  create,
  rename,
  remove,
  addTracks,
  removeTrack,
  removeTracks,
  reorder,
  tracksToQueue,
  listDaily,
  getDaily,
  saveDay,
  exportPart
} from "./playlists.js";
import { canEditPlaylist } from "./permissions.js";
import { PlayHistory } from "../models/index.js";
import { resetDb, makeUser, track } from "./test-helpers.js";

process.env.TZ = `America/New_York`;

const at = (m, d, h = 12, min = 0) => new Date(2026, m - 1, d, h, min).getTime();
let host;
let ann;
let bob;

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(at(12, 9));
  resetDb();
  host = makeUser(`h`, `host`);
  ann = makeUser(`a`);
  bob = makeUser(`b`);
});
afterEach(() => vi.useRealTimers());

const names = id => get(id).tracks.map(t => t.Name);

describe(`playlist CRUD`, () => {
  it(`lets any member create one, with cleaned tracks and no repeats`, () => {
    const result = create(ann, { name: `  Road   trip `, tracks: [track(1), track(1), { ID: `x`, Type: `nope` }, track(2, { evil: true })] });
    expect(result).toMatchObject({ ok: true, name: `Road trip` });
    const playlist = get(result.id);
    expect(playlist).toMatchObject({ name: `Road trip`, trackCount: 2, createdBy: { id: `a`, name: `A` }, savedFromDay: null });
    expect(playlist.tracks.map(t => [t.ID, t.position, t.addedBy])).toEqual([[`id1`, 0, `a`], [`id2`, 1, `a`]]);
    expect(playlist.tracks[1].evil).toBeUndefined();
  });

  it(`validates names`, () => {
    expect(create(ann, { name: `` }).ok).toBe(false);
    expect(create(ann, { name: `   ` }).ok).toBe(false);
    expect(create(ann, { name: `x`.repeat(61) }).ok).toBe(false);
    expect(create(ann, { name: `x`.repeat(60) }).ok).toBe(true);
    expect(create(ann, null).ok).toBe(false);
  });

  it(`lists everyone's playlists with counts, creators and up to 4 covers`, () => {
    const a = create(ann, { name: `A`, tracks: [1, 2, 3, 4, 5].map(n => track(n)) }).id;
    vi.advanceTimersByTime(1000);
    const b = create(bob, { name: `B`, tracks: [track(9, { Image: null })] }).id;
    const all = list();
    expect(all.map(p => p.id)).toEqual([b, a]);
    expect(all[1]).toMatchObject({ trackCount: 5, covers: [`img1`, `img2`, `img3`, `img4`], createdBy: { id: `a` } });
    expect(all[0]).toMatchObject({ trackCount: 1, covers: [] });
    expect(get(9999)).toBeNull();
  });

  it(`lets anyone add tracks, skipping ones already there`, () => {
    const { id } = create(ann, { name: `A`, tracks: [track(1)] });
    expect(addTracks(bob, { id, tracks: [track(1), track(2), track(3)] })).toMatchObject({ ok: true, added: 2 });
    expect(addTracks(bob, { id, tracks: [track(2)] }).ok).toBe(false);
    expect(get(id).tracks.map(t => [t.ID, t.addedBy])).toEqual([[`id1`, `a`], [`id2`, `b`], [`id3`, `b`]]);
    expect(addTracks(bob, { id: 999, tracks: [track(1)] }).ok).toBe(false);
  });

  it(`lets only the creator or a host rename, remove, reorder and delete`, () => {
    const { id } = create(ann, { name: `A`, tracks: [track(1), track(2), track(3)] });
    const attempts = user => [
      rename(user, { id, name: `New` }),
      removeTrack(user, { id, position: 0 }),
      reorder(user, { id, order: [2, 1, 0] }),
      remove(user, { id })
    ];
    attempts(bob).forEach(result => expect(result).toEqual({ ok: false, message: `Only the creator or a host can change this playlist` }));
    expect(get(id)).toMatchObject({ name: `A`, trackCount: 3 });
    expect(canEditPlaylist(bob, { created_by: `a` }).ok).toBe(false);

    expect(rename(ann, { id, name: `Mine` }).ok).toBe(true);
    expect(reorder(host, { id, order: [2, 0, 1] }).ok).toBe(true);
    expect(names(id)).toEqual([`Song 3`, `Song 1`, `Song 2`]);
    expect(removeTrack(host, { id, position: 1 }).ok).toBe(true);
    expect(names(id)).toEqual([`Song 3`, `Song 2`]);
    expect(get(id).tracks.map(t => t.position)).toEqual([0, 1]);
    expect(remove(host, { id }).ok).toBe(true);
    expect(get(id)).toBeNull();
  });

  it(`removes several songs at once with the same permissions`, () => {
    const { id } = create(ann, { name: `A`, tracks: [1, 2, 3, 4].map(n => track(n)) });
    expect(removeTracks(bob, { id, positions: [0] })).toEqual({ ok: false, message: `Only the creator or a host can change this playlist` });
    expect(removeTracks(ann, { id, positions: [] }).ok).toBe(false);
    expect(removeTracks(ann, { id, positions: [0, 9] }).ok).toBe(false);
    expect(removeTracks(ann, { id, positions: [`0`] }).ok).toBe(false);
    expect(removeTracks(ann, { id, positions: [3, 1, 1] })).toEqual({ ok: true, removed: 2 });
    expect(names(id)).toEqual([`Song 1`, `Song 3`]);
    expect(get(id).tracks.map(t => t.position)).toEqual([0, 1]);
  });

  it(`rejects bad positions and orders`, () => {
    const { id } = create(ann, { name: `A`, tracks: [track(1), track(2)] });
    expect(removeTrack(ann, { id, position: 2 }).ok).toBe(false);
    expect(removeTrack(ann, { id, position: -1 }).ok).toBe(false);
    [[0], [0, 0], [0, 2], [0, 1, 1], `x`, [`0`, `1`]].forEach(order => expect(reorder(ann, { id, order }).ok).toBe(false));
    expect(names(id)).toEqual([`Song 1`, `Song 2`]);
    expect(rename(ann, { id: `x`, name: `n` }).ok).toBe(false);
  });

  it(`returns the songs to queue, in order or shuffled`, () => {
    const { id } = create(ann, { name: `A`, tracks: [1, 2, 3, 4].map(n => track(n)) });
    expect(tracksToQueue({ id }).tracks.map(t => t.ID)).toEqual([`id1`, `id2`, `id3`, `id4`]);
    expect(tracksToQueue({ id, shuffle: true }, () => 0).tracks.map(t => t.ID)).toEqual([`id2`, `id3`, `id4`, `id1`]);
    expect(tracksToQueue({ id: create(ann, { name: `E` }).id }).ok).toBe(false);
    expect(tracksToQueue({ id: 99 }).ok).toBe(false);
  });
});

const play = (n, startedAt, extra = {}) =>
  PlayHistory.add({
    queueId: `q${startedAt}`,
    trackKey: `youtube:id${n}`,
    track: track(n),
    addedBy: `a`,
    startedAt,
    playedMs: 200000,
    durationMs: 200000,
    completed: true,
    ...extra
  });

describe(`daily playlists`, () => {
  it(`groups qualified plays by local day, newest first, across midnight`, () => {
    play(1, at(12, 8, 23, 59));
    play(2, at(12, 9, 0, 1));
    play(3, at(12, 9, 8));
    expect(listDaily()).toEqual([
      { day: `2026-12-09`, label: `Wed, Dec 9`, trackCount: 2, covers: [`img2`, `img3`], saved: false },
      { day: `2026-12-08`, label: `Tue, Dec 8`, trackCount: 1, covers: [`img1`], saved: false }
    ]);
  });

  it(`counts only completed or 30 s plays and de-duplicates by song`, () => {
    play(1, at(12, 9, 9));
    play(2, at(12, 9, 10), { completed: false, playedMs: 29999 });
    play(3, at(12, 9, 11), { completed: false, playedMs: 30000 });
    play(1, at(12, 9, 12));
    play(4, at(12, 5, 12), { completed: false, playedMs: 1000 });
    expect(listDaily().map(d => [d.day, d.trackCount])).toEqual([[`2026-12-09`, 2]]);
    expect(getDaily(`2026-12-09`).tracks.map(t => t.ID)).toEqual([`id1`, `id3`]);
  });

  it(`keeps the last 30 days (today included) and drops older ones`, () => {
    play(1, at(11, 10, 0, 5));
    play(2, at(11, 9, 23, 55));
    expect(listDaily().map(d => d.day)).toEqual([`2026-11-10`]);
    expect(getDaily(`2026-11-10`)).toMatchObject({ day: `2026-11-10`, tracks: [expect.objectContaining({ ID: `id1` })] });
    expect(getDaily(`2026-11-09`)).toBeNull();
    expect(getDaily(`2026-12-10`)).toBeNull();
    expect(getDaily(`nonsense`)).toBeNull();
    expect(getDaily(`2026-02-30`)).toBeNull();
  });

  it(`is an empty list and an empty day when nothing was played`, () => {
    expect(listDaily()).toEqual([]);
    expect(getDaily(`2026-12-07`)).toMatchObject({ tracks: [], saved: false });
  });

  it(`saves a day as a real playlist and marks it saved`, () => {
    play(1, at(12, 8, 22));
    play(2, at(12, 8, 23));
    play(1, at(12, 8, 23, 30));
    const result = saveDay(bob, { day: `2026-12-08` });
    expect(result).toMatchObject({ ok: true, name: `Tue, Dec 8 2026` });
    expect(get(result.id)).toMatchObject({ name: `Tue, Dec 8 2026`, savedFromDay: `2026-12-08`, createdBy: { id: `b` }, trackCount: 2 });
    expect(names(result.id)).toEqual([`Song 1`, `Song 2`]);
    expect(get(result.id).tracks[0].addedBy).toBe(`a`);
    expect(listDaily()[0]).toMatchObject({ day: `2026-12-08`, saved: true });
    expect(getDaily(`2026-12-08`).saved).toBe(true);
    expect(saveDay(ann, { day: `2026-12-08` }).ok).toBe(false);
  });

  it(`takes a custom name, and refuses empty, old and bogus days`, () => {
    play(1, at(12, 7));
    expect(saveDay(ann, { day: `2026-12-07`, name: `x`.repeat(61) }).ok).toBe(false);
    expect(saveDay(ann, { day: `2026-12-07`, name: ` Friday   jams ` })).toMatchObject({ ok: true, name: `Friday jams` });
    expect(saveDay(ann, { day: `2026-12-06` })).toMatchObject({ ok: false, message: `Nothing was played that day` });
    expect(saveDay(ann, { day: `2026-01-01` }).ok).toBe(false);
    expect(saveDay(ann, { day: `soon` }).ok).toBe(false);
    expect(saveDay(ann, undefined).ok).toBe(false);
  });

  it(`unsaves a day when its playlist is deleted`, () => {
    play(1, at(12, 7));
    const { id } = saveDay(ann, { day: `2026-12-07` });
    remove(ann, { id });
    expect(listDaily()[0].saved).toBe(false);
  });
});

describe(`exportPart`, () => {
  const ids = { id1: `v1`, id2: `v2`, id3: `v1`, id4: null };
  const videoIdOf = async t => {
    if (t.ID === `boom`) throw new Error(`down`);
    return ids[t.ID] ?? null;
  };

  it(`links the matched videos once each and counts the misses`, async () => {
    const part = await exportPart([track(1), track(2), track(3), track(4), { ID: `boom`, Type: `deezer` }], 0, { videoIdOf });
    expect(part).toEqual({ total: 5, from: 0, count: 5, url: `https://www.youtube.com/watch_videos?video_ids=v1,v2`, matched: 2, unmatched: 2 });
  });

  it(`takes 50 tracks at a time from the given start`, async () => {
    const many = Array.from({ length: 120 }, (_, i) => ({ ID: `t${i}`, Type: `youtube` }));
    const part = await exportPart(many, 50, { videoIdOf: async t => t.ID });
    expect(part).toMatchObject({ total: 120, from: 50, count: 50, matched: 50, unmatched: 0 });
    expect(part.url).toContain(`video_ids=t50,t51`);
    expect((await exportPart(many, 100, { videoIdOf: async t => t.ID })).count).toBe(20);
  });

  it(`keeps lookups to the concurrency limit`, async () => {
    let live = 0;
    let peak = 0;
    const slow = async t => {
      live++;
      peak = Math.max(peak, live);
      await new Promise(r => setTimeout(r, 1));
      live--;
      return t.ID;
    };
    vi.useRealTimers();
    await exportPart(Array.from({ length: 12 }, (_, i) => ({ ID: `t${i}` })), 0, { videoIdOf: slow, concurrency: 3 });
    expect(peak).toBe(3);
  });

  it(`gives no url when nothing matched or the start is off the end`, async () => {
    expect((await exportPart([track(4)], 0, { videoIdOf })).url).toBeNull();
    expect(await exportPart([track(1)], 5, { videoIdOf })).toMatchObject({ count: 0, url: null });
  });
});
