import { describe, it, expect, beforeEach } from "vitest";
import { db } from "../models/db.js";
import { PlayHistory, User, Song, ArtistImage } from "../models/index.js";
import { getHistory, getStats } from "./history-query.js";

const avatar = { data: Buffer.from(`x`), mime: `image/png` };
const track = (n, Artist = `Artist`) => ({ ID: `id${n}`, Type: `youtube`, Name: `Song ${n}`, Artist, Album: `Album`, Image: `img${n}`, Length: 100 });

let started;
const play = (n, { artist, addedBy = `u1`, playedMs = 60000, completed = false } = {}) => {
  started += 1000;
  PlayHistory.add({
    queueId: `q${started}`,
    trackKey: `youtube:id${n}`,
    track: track(n, artist),
    addedBy,
    startedAt: started,
    playedMs,
    durationMs: 100000,
    completed
  });
};

beforeEach(() => {
  ["play_history", "library_songs", "artist_images", "users"].forEach(table => db.exec(`DELETE FROM ${table}`));
  started = 1000000;
  User.findOrCreate(`u1`);
  User.updateProfile(`u1`, `Ann`, avatar);
  User.findOrCreate(`u2`);
  User.updateProfile(`u2`, `Bob`, avatar);
});

describe(`getHistory`, () => {
  it(`pages newest first and resolves users in bulk`, () => {
    [1, 2, 3, 4, 5].forEach(n => play(n, { addedBy: n % 2 ? `u1` : `ghost` }));
    const first = getHistory({ limit: 2 });
    expect(first.items.map(i => i.track.ID)).toEqual([`id5`, `id4`]);
    expect(first.items[0].addedBy).toEqual({ id: `u1`, name: `Ann`, avatarVersion: 2 });
    expect(first.items[1].addedBy).toBeNull();
    expect(first.nextBefore).toBe(first.items[1].startedAt);

    const second = getHistory({ limit: 2, before: first.nextBefore });
    expect(second.items.map(i => i.track.ID)).toEqual([`id3`, `id2`]);
    const last = getHistory({ limit: 2, before: second.nextBefore });
    expect(last.items.map(i => i.track.ID)).toEqual([`id1`]);
    expect(last.nextBefore).toBeNull();
  });

  it(`shapes items and tracks, and caps the limit`, () => {
    play(1, { completed: true });
    const { items } = getHistory({ limit: 100000 });
    expect(items[0]).toEqual({
      id: expect.any(Number),
      track: { ID: `id1`, Type: `youtube`, Name: `Song 1`, Artist: `Artist`, Album: `Album`, Image: `img1`, ArtistImage: null, Length: 100 },
      addedBy: { id: `u1`, name: `Ann`, avatarVersion: 2 },
      startedAt: 1001000,
      playedMs: 60000,
      durationMs: 100000,
      completed: true,
      skipped: false
    });
  });
});

describe(`getStats`, () => {
  it(`aggregates plays`, () => {
    ArtistImage.setImage(`Band`, null, `http://band`);
    Song.save({ id: `lib1`, source: `youtube`, title: `Lib`, artist: `Solo`, lengthS: 10, artistImage: `http://solo` }, `u1`);
    play(1, { artist: `Band` });
    play(1, { artist: `Band`, addedBy: `u2`, completed: true, playedMs: 5000 });
    play(1, { artist: `Band`, addedBy: `u2`, playedMs: 6000 });
    play(2, { artist: `Solo` });
    play(3, { artist: `Unknown`, addedBy: `u2` });

    const stats = getStats();
    expect(stats.recentlyPlayed.map(t => t.ID)).toEqual([`id3`, `id2`, `id1`]);
    expect(stats.mostPlayed.map(m => [m.track.ID, m.plays])).toEqual([
      [`id1`, 2],
      [`id3`, 1],
      [`id2`, 1]
    ]);
    expect(stats.recentlyAdded).toEqual([
      { ID: `lib1`, Type: `youtube`, Name: `Lib`, Artist: `Solo`, Album: `Unknown`, Image: null, ArtistImage: `http://solo`, Length: 10 }
    ]);
    expect(stats.topArtists).toEqual([
      { name: `Band`, image: `http://band`, plays: 2 },
      { name: `Solo`, image: `http://solo`, plays: 1 }
    ]);
    expect(stats.topContributors).toEqual([
      { user: { id: `u2`, name: `Bob`, avatarVersion: 2 }, plays: 2 },
      { user: { id: `u1`, name: `Ann`, avatarVersion: 2 }, plays: 2 }
    ]);
    expect(stats.recentlyPlayed[1].ArtistImage).toBe(`http://solo`);
  });

  it(`is empty on a fresh database`, () => {
    expect(getStats()).toEqual({ recentlyPlayed: [], mostPlayed: [], recentlyAdded: [], topArtists: [], topContributors: [] });
  });
});
