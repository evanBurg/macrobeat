import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";

const json = body => new Response(JSON.stringify(body), { status: 200, headers: { "Content-Type": `application/json` } });

const track = (id, title, album, rank, artist = `M83`) => ({
  id,
  title,
  rank,
  duration: 244,
  isrc: `ISRC${id}`,
  artist: { name: artist, picture_xl: `http://artist/${artist}` },
  album: { title: album, cover_xl: `http://cover/${id}/1000x1000.jpg` }
});

let service;
let fetchMock;

const mockDeezer = api => {
  fetchMock = vi.fn(async url => json(api(new URL(url))));
  vi.stubGlobal(`fetch`, fetchMock);
};

beforeEach(async () => {
  vi.resetModules();
  vi.spyOn(console, `log`).mockImplementation(() => {});
  service = await import(`./deezer-service.js`);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe(`deezer search`, () => {
  it(`prefers the original album over a more popular remix EP`, async () => {
    mockDeezer(() => ({
      data: [
        track(1, `Midnight City`, `Midnight City (Remix EP)`, 909964),
        track(2, `Midnight City`, `Hurry up, We're Dreaming`, 634195),
        track(3, `Midnight City (Eric Prydz Private Remix)`, `Midnight City (Eric Prydz Private Remix)`, 471475)
      ]
    }));
    const results = await service.search(`m83 midnight city`);
    expect(results[0]).toEqual({
      id: `2`,
      title: `Midnight City`,
      artist: `M83`,
      album: `Hurry up, We're Dreaming`,
      image: `http://cover/2/1000x1000.jpg`,
      lengthS: 244,
      rank: 634195,
      source: `deezer`
    });
    expect(results.map(r => r.id)).toEqual([`2`, `3`]);
  });

  it(`does not rank down a release whose own title says remix, live or single`, async () => {
    mockDeezer(() => ({
      data: [
        track(1, `Song`, `Greatest Hits`, 900),
        track(2, `Song (Live)`, `Live in Paris`, 100),
        track(3, `Other`, `Other (Single)`, 500, `Someone`),
        track(4, `Song`, `Studio Album`, 50)
      ]
    }));
    const results = await service.search(`song`);
    expect(results.map(r => r.id)).toEqual([`4`, `2`, `3`]);
  });

  it(`uses the Deezer rank between equally original releases`, async () => {
    mockDeezer(() => ({ data: [track(1, `Song`, `Album A`, 100), track(2, `Song`, `Album B`, 900)] }));
    expect((await service.search(`song`)).map(r => r.id)).toEqual([`2`]);
  });

  it(`keeps Deezer's relevance order across different songs`, async () => {
    mockDeezer(() => ({
      data: [track(1, `First`, `A`, 1), track(2, `Second`, `B`, 999999), track(3, `Third`, `C`, 5)]
    }));
    expect((await service.search(`q`)).map(r => r.title)).toEqual([`First`, `Second`, `Third`]);
  });

  it(`caches searches and shares identical in-flight ones`, async () => {
    mockDeezer(() => ({ data: [track(1, `Song`, `Album`, 1)] }));
    await Promise.all([service.search(`Cache me`), service.search(`cache me`)]);
    await service.search(`cache me`);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it(`returns as many as asked for and fetches extra to fold duplicates`, async () => {
    mockDeezer(url => ({ data: Array.from({ length: Number(url.searchParams.get(`limit`)) }, (_, i) => track(i + 1, `Song ${i}`, `A`, i)) }));
    const results = await service.search(`many`, 30);
    expect(results).toHaveLength(30);
    expect(fetchMock.mock.calls[0][0]).toContain(`limit=60`);
  });

  it(`sends a user agent`, async () => {
    mockDeezer(() => ({ data: [] }));
    await service.search(`anything`);
    expect(fetchMock.mock.calls[0][1].headers[`User-Agent`]).toBe(`Macrobeat/2.0`);
  });

  it(`backs off after a quota error`, async () => {
    mockDeezer(() => ({ error: { type: `Exception`, message: `Quota limit exceeded`, code: 4 } }));
    await expect(service.search(`one`)).rejects.toThrow(`Quota`);
    await expect(service.search(`two`)).rejects.toThrow(`rate limited`);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe(`deezer artist images`, () => {
  it(`returns picture_xl of the matching artist and remembers it`, async () => {
    mockDeezer(() => ({
      data: [
        { name: `Daft Punk Tribute`, picture_xl: `http://wrong` },
        { name: `Daft Punk`, picture_xl: `http://right/1000x1000.jpg` }
      ]
    }));
    expect(await service.findArtistImage(`Daft Punk`)).toBe(`http://right/1000x1000.jpg`);
    expect(await service.findArtistImage(`daft punk`)).toBe(`http://right/1000x1000.jpg`);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it(`ignores placeholder pictures and remembers misses`, async () => {
    mockDeezer(() => ({ data: [{ name: `Nobody`, picture_xl: `https://cdn-images.dzcdn.net/images/artist//1000x1000-000000-80-0-0.jpg` }] }));
    expect(await service.findArtistImage(`Nobody`)).toBe(false);
    expect(await service.findArtistImage(`Nobody`)).toBe(false);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe(`deezer album tracks`, () => {
  const api = url => {
    if (url.pathname === `/search/album`) {
      return { data: [{ id: 7, title: `Hurry Up, We're Dreaming`, artist: { name: `M83` } }, { id: 8, title: `Other`, artist: { name: `M83` } }] };
    }
    return {
      title: `Hurry Up, We're Dreaming`,
      cover_xl: `http://cover/7`,
      artist: { name: `M83` },
      tracks: { data: [{ id: 1, title: `Intro`, duration: 100, rank: 5 }, { id: 2, title: `Midnight City`, duration: 244, rank: 9 }] }
    };
  };

  it(`returns the whole album in track order, shaped like search results`, async () => {
    mockDeezer(api);
    const tracks = await service.albumTracks({ artist: `M83`, album: `Hurry up, we're dreaming` });
    expect(tracks.map(t => t.title)).toEqual([`Intro`, `Midnight City`]);
    expect(tracks[1]).toMatchObject({ id: `2`, artist: `M83`, album: `Hurry Up, We're Dreaming`, image: `http://cover/7`, lengthS: 244, source: `deezer` });
  });

  it(`returns nothing when no album is close`, async () => {
    mockDeezer(() => ({ data: [{ id: 9, title: `Unrelated`, artist: { name: `Someone` } }] }));
    expect(await service.albumTracks({ artist: `M83`, album: `Junk Drawer` })).toEqual([]);
  });
});

describe(`deezer album cards and detail`, () => {
  it(`maps search/album results to cards`, async () => {
    mockDeezer(url => {
      expect(url.pathname).toBe(`/search/album`);
      expect(url.searchParams.get(`limit`)).toBe(`5`);
      return { data: [{ id: 7, title: `Hurry Up`, artist: { name: `M83` }, cover_xl: `http://cover/7`, nb_tracks: 22, release_date: `2011-10-18` }, { id: 8, title: `Bare` }] };
    });
    expect(await service.searchAlbums(`m83`, 5)).toEqual([
      { id: `7`, title: `Hurry Up`, artist: `M83`, image: `http://cover/7`, year: 2011, count: 22, source: `deezer` },
      { id: `8`, title: `Bare`, artist: ``, image: null, year: null, count: null, source: `deezer` }
    ]);
  });

  it(`returns an album with every track titled by the album`, async () => {
    mockDeezer(() => ({
      id: 7,
      title: `Hurry Up`,
      cover_xl: `http://cover/7`,
      artist: { name: `M83` },
      tracks: { data: [{ id: 1, title: `Intro`, duration: 100, artist: { name: `Guest` }, album: { title: `Hurry Up (Deluxe)` } }, { id: 2, title: `Outro`, duration: 50 }] }
    }));
    const album = await service.albumById(`7`);
    expect(album).toMatchObject({ id: `7`, title: `Hurry Up`, artist: `M83`, image: `http://cover/7` });
    expect(album.tracks.map(t => [t.id, t.artist, t.album, t.source])).toEqual([
      [`1`, `Guest`, `Hurry Up`, `deezer`],
      [`2`, `M83`, `Hurry Up`, `deezer`]
    ]);
  });

  it(`returns null when Deezer has no such album`, async () => {
    mockDeezer(() => ({ error: { code: 800, message: `no data` } }));
    expect(await service.albumById(`999`)).toBeNull();
  });

  it(`throws on other Deezer errors`, async () => {
    mockDeezer(() => ({ error: { code: 100, message: `broken` } }));
    await expect(service.albumById(`7`)).rejects.toThrow();
  });
});
