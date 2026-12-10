import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";

const search = vi.fn();
const create = vi.fn(async () => ({ music: { search } }));
vi.mock(`youtubei.js`, () => ({ Innertube: { create }, Log: { setLevel: vi.fn(), Level: { NONE: 0 } } }));

const { findSong, scoreSong } = await import(`./youtube-music-service.js`);

const item = (id, title, artists, seconds) => ({
  id,
  title,
  artists: artists.map(name => ({ name })),
  duration: { seconds }
});
const respond = items => search.mockResolvedValue({ contents: [{ contents: items }] });

const wanted = { artist: `M83`, title: `Midnight City`, durationS: 244 };

beforeEach(() => {
  vi.spyOn(console, `log`).mockImplementation(() => {});
  search.mockReset();
});

afterEach(() => vi.restoreAllMocks());

describe(`findSong`, () => {
  it(`picks the official upload over covers, remixes and wrong lengths`, async () => {
    respond([
      item(`es`, `Midnight City (Versión En Español)`, [`Josier`], 119),
      item(`cover`, `Midnight City`, [`Benjamin Francis Leftwich`], 196),
      item(`slow`, `midnight city (slowed reverb)`, [`fedo DJ`], 268),
      item(`official`, `Midnight City`, [`M83`], 244)
    ]);
    expect(await findSong(wanted)).toBe(`official`);
    expect(search).toHaveBeenCalledWith(`M83 Midnight City`, { type: `song` });
  });

  it(`prefers a duration within 3 seconds between otherwise equal uploads`, async () => {
    respond([item(`long`, `Midnight City`, [`M83`], 290), item(`close`, `Midnight City`, [`M83`], 242)]);
    expect(await findSong(wanted)).toBe(`close`);
  });

  it(`returns null when nothing resembles the song`, async () => {
    respond([item(`a`, `Completely Different`, [`Other`], 244), item(`b`, `Midnight Cityscape Ambient`, [`Someone`], 600)]);
    expect(await findSong(wanted)).toBeNull();
  });

  it(`returns null for empty results`, async () => {
    search.mockResolvedValue({ contents: [] });
    expect(await findSong(wanted)).toBeNull();
  });

  it(`creates the Innertube client only once, lazily`, async () => {
    vi.resetModules();
    const fresh = await import(`./youtube-music-service.js`);
    create.mockClear();
    respond([item(`official`, `Midnight City`, [`M83`], 244)]);
    expect(create).not.toHaveBeenCalled();
    await Promise.all([fresh.findSong(wanted), fresh.findSong({ ...wanted, title: `Other` })]);
    await fresh.findSong(wanted);
    expect(create).toHaveBeenCalledTimes(1);
  });
});

describe(`scoreSong`, () => {
  const song = (title, artists, durationS) => ({ title, artists, durationS });

  it(`rewards matching artist and duration`, () => {
    const good = scoreSong(wanted, song(`Midnight City`, [`M83`], 244)).score;
    expect(good).toBeGreaterThan(scoreSong(wanted, song(`Midnight City`, [`Another`], 244)).score);
    expect(good).toBeGreaterThan(scoreSong(wanted, song(`Midnight City`, [`M83`], 100)).score);
  });

  it(`penalizes live and remix versions that were not asked for`, () => {
    const plain = scoreSong(wanted, song(`Midnight City`, [`M83`], 244)).score;
    expect(scoreSong(wanted, song(`Midnight City (Live)`, [`M83`], 244)).score).toBeLessThan(plain);
    const live = { ...wanted, title: `Midnight City (Live)` };
    expect(scoreSong(live, song(`Midnight City (Live)`, [`M83`], 244)).score).toBeGreaterThan(plain - 0.01);
  });

  it(`still scores when the artist is unknown`, () => {
    expect(scoreSong({ title: `Midnight City` }, song(`Midnight City`, [`M83`], 244)).titleSimilarity).toBe(1);
  });
});

describe(`findSong exclude`, () => {
  it(`skips videos that were already tried`, async () => {
    respond([item(`bad`, `Midnight City`, [`M83`], 244), item(`alt`, `Midnight City`, [`M83`], 245)]);
    expect(await findSong({ ...wanted, exclude: [`bad`] })).toBe(`alt`);
  });
});
