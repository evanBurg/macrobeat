import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";

const search = vi.fn();
const getAlbum = vi.fn();
const create = vi.fn(async () => ({ music: { search, getAlbum } }));
vi.mock(`youtubei.js`, () => ({ Innertube: { create }, Log: { setLevel: vi.fn(), Level: { NONE: 0 } } }));

const { findSong, scoreSong, largeArtwork, formatSong, search: searchMusic, searchAlbums, albumById } = await import(`./youtube-music-service.js`);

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

describe(`largeArtwork`, () => {
  it(`asks Google image links for a big square`, () => {
    expect(largeArtwork([{ url: `https://lh3.googleusercontent.com/abc=w60-h60-l90-rj`, width: 60 }], `v`)).toBe(`https://lh3.googleusercontent.com/abc=w544-h544-l90-rj`);
    expect(largeArtwork([{ url: `https://yt3.ggpht.com/abc=s60` }], `v`)).toBe(`https://yt3.ggpht.com/abc=w544-h544`);
  });

  it(`takes the widest video still`, () => {
    const thumbs = [{ url: `big`, width: 853 }, { url: `mid`, width: 800 }, { url: `small`, width: 400 }];
    expect(largeArtwork(thumbs, `v`)).toBe(`big`);
  });

  it(`falls back to the standard still`, () => {
    expect(largeArtwork(undefined, `v`)).toBe(`https://i.ytimg.com/vi/v/hqdefault.jpg`);
    expect(largeArtwork([], undefined)).toBeNull();
  });
});

describe(`search`, () => {
  const song = (id, title) => ({
    ...item(id, title, [`M83`, `Guest`], 244),
    album: { name: `Album` },
    thumbnail: { contents: [{ url: `https://yt3.googleusercontent.com/abc=w120-h120-l90-rj`, width: 120, height: 120 }] }
  });

  it(`formats clean song rows that play through YouTube`, () => {
    expect(formatSong(song(`v1`, `Midnight City`))).toEqual({
      id: `v1`,
      title: `Midnight City`,
      artist: `M83, Guest`,
      album: `Album`,
      image: `https://yt3.googleusercontent.com/abc=w544-h544-l90-rj`,
      lengthS: 244,
      source: `youtube`
    });
  });

  it(`follows continuations until it has enough`, async () => {
    const next = { contents: { contents: [song(`c`, `Three`), song(`d`, `Four`)] }, has_continuation: false };
    search.mockResolvedValue({
      contents: [{ contents: [song(`a`, `One`), song(`b`, `Two`)] }],
      has_continuation: true,
      getContinuation: async () => next
    });
    expect((await searchMusic(`m83`, 3)).map(s => s.id)).toEqual([`a`, `b`, `c`]);
  });

  it(`stops at the first page when it has enough`, async () => {
    const getContinuation = vi.fn();
    search.mockResolvedValue({ contents: [{ contents: [song(`a`, `One`), song(`b`, `Two`)] }], has_continuation: true, getContinuation });
    expect(await searchMusic(`m83`, 2)).toHaveLength(2);
    expect(getContinuation).not.toHaveBeenCalled();
  });
});

describe(`album search and detail`, () => {
  const art = [{ url: `https://lh3.googleusercontent.com/abc=w60-h60`, width: 60 }];

  it(`maps album results to cards`, async () => {
    respond([
      { id: `MPREb_1`, title: `Hurry Up`, artists: [{ name: `M83` }], year: `2011`, thumbnail: { contents: art } },
      { id: `MPREb_2`, title: `Other`, author: { name: `Someone` }, year: `n/a` },
      { title: `No id` }
    ]);
    expect(await searchAlbums(`m83`, 5)).toEqual([
      { id: `MPREb_1`, title: `Hurry Up`, artist: `M83`, image: `https://lh3.googleusercontent.com/abc=w544-h544`, year: 2011, count: null, source: `ytmusic` },
      { id: `MPREb_2`, title: `Other`, artist: `Someone`, image: null, year: null, count: null, source: `ytmusic` }
    ]);
    expect(search).toHaveBeenCalledWith(`m83`, { type: `album` });
  });

  it(`returns tracks titled by the album header`, async () => {
    getAlbum.mockResolvedValue({
      header: { title: `Hurry Up`, author: { name: `M83` }, thumbnails: art },
      contents: [item(`v1`, `Intro`, [], 100), item(`v2`, `Midnight City`, [`M83`], 244)]
    });
    const album = await albumById(`MPREb_1`);
    expect(album).toMatchObject({ id: `MPREb_1`, title: `Hurry Up`, artist: `M83` });
    expect(album.tracks.map(t => [t.id, t.artist, t.album, t.source])).toEqual([
      [`v1`, `M83`, `Hurry Up`, `youtube`],
      [`v2`, `M83`, `Hurry Up`, `youtube`]
    ]);
  });

  it(`reads the newer header shape and returns null for an empty page`, async () => {
    getAlbum.mockResolvedValue({ header: { title: `Hurry Up`, strapline_text_one: `M83`, thumbnail: { contents: art } }, contents: [item(`v1`, `Intro`, [], 100)] });
    expect(await albumById(`MPREb_1`)).toMatchObject({ artist: `M83`, image: `https://lh3.googleusercontent.com/abc=w544-h544` });
    getAlbum.mockResolvedValue({ header: {}, contents: [] });
    expect(await albumById(`MPREb_2`)).toBeNull();
  });
});
