import { describe, it, expect } from "vitest";
import { toResult, isArtPath, isPartKey, toAlbumCard, toAlbumDetail, mergeTracks, orderBases } from "./plex-service.js";

const track = (extra = {}) => ({
  title: `Song`,
  originalTitle: `Featured Artist`,
  grandparentTitle: `Album Artist`,
  parentTitle: `The Album`,
  duration: 215400,
  thumb: `/library/metadata/12/thumb/1700000000`,
  Media: [{ Part: [{ key: `/library/parts/55/1700000000/file.flac` }] }],
  ...extra
});

describe(`toResult`, () => {
  it(`maps a normal track`, () => {
    expect(toResult(track())).toEqual({
      id: `/library/parts/55/1700000000/file.flac`,
      title: `Song`,
      artist: `Featured Artist`,
      album: `The Album`,
      image: `/api/plex/art?path=${encodeURIComponent(`/library/metadata/12/thumb/1700000000`)}`,
      lengthS: 215,
      source: `plex`
    });
  });

  it(`falls back to the album artist when there is no original title`, () => {
    expect(toResult(track({ originalTitle: undefined })).artist).toBe(`Album Artist`);
  });

  it(`uses the album or artist artwork, and null when there is none`, () => {
    expect(toResult(track({ thumb: undefined, parentThumb: `/library/metadata/3/thumb/9` })).image).toContain(encodeURIComponent(`/library/metadata/3/thumb/9`));
    expect(toResult(track({ thumb: undefined })).image).toBeNull();
  });

  it(`skips tracks with no playable part`, () => {
    expect(toResult(track({ Media: [] }))).toBeNull();
    expect(toResult(track({ Media: undefined }))).toBeNull();
  });
});

describe(`isArtPath`, () => {
  it(`accepts thumb and art paths`, () => {
    expect(isArtPath(`/library/metadata/12/thumb/1700000000`)).toBe(true);
    expect(isArtPath(`/library/metadata/12/art/5`)).toBe(true);
  });

  it(`rejects anything else`, () => {
    expect(isArtPath(`/library/metadata/12/thumb/../../../../etc`)).toBe(false);
    expect(isArtPath(`/library/metadata/../thumb/1`)).toBe(false);
    expect(isArtPath(`/library/parts/55/1/file.flac`)).toBe(false);
    expect(isArtPath(`/library/metadata/12/thumb/1?X-Plex-Token=x`)).toBe(false);
    expect(isArtPath(`http://evil.example/library/metadata/12/thumb/1`)).toBe(false);
    expect(isArtPath(`//evil.example/library/metadata/12/thumb/1`)).toBe(false);
    expect(isArtPath(undefined)).toBe(false);
    expect(isArtPath([`/library/metadata/12/thumb/1`])).toBe(false);
  });
});

describe(`isPartKey`, () => {
  it(`accepts Plex audio file paths`, () => {
    expect(isPartKey(`/library/parts/123/1700000000/file.flac`)).toBe(true);
    expect(isPartKey(`/library/parts/9/1/file.mp3`)).toBe(true);
  });

  it(`refuses anything else a phone could send`, () => {
    for (const value of [`/myplex/account`, `/library/sections`, `/library/parts/1/2/../../../accounts`, `/library/parts/1/2/file.mp3?X-Plex-Token=x`, `/library/parts/1/2/a/b.mp3`, `https://evil.example/library/parts/1/2/f.mp3`, ``, undefined]) {
      expect(isPartKey(value)).toBe(false);
    }
  });
});

describe(`album shapes`, () => {
  it(`maps an album hub entry to a card`, () => {
    expect(toAlbumCard({ ratingKey: `42`, title: `Hurry Up`, parentTitle: `M83`, year: 2011, leafCount: 22, thumb: `/library/metadata/42/thumb/1700000000` })).toEqual({
      id: `42`,
      title: `Hurry Up`,
      artist: `M83`,
      image: `/api/plex/art?path=${encodeURIComponent(`/library/metadata/42/thumb/1700000000`)}`,
      year: 2011,
      count: 22,
      source: `plex`
    });
  });

  it(`leaves out missing or unsafe card fields`, () => {
    expect(toAlbumCard({ ratingKey: 5, title: `X`, thumb: `/etc/passwd` })).toMatchObject({ id: `5`, artist: ``, image: null, year: null, count: null });
  });

  it(`keeps tracks in order and titles each with the album`, () => {
    const album = toAlbumDetail(`42`, {
      title2: `Fallback`,
      thumb: `/library/metadata/42/thumb/1700000000`,
      Metadata: [track({ title: `One`, parentTitle: `The Album` }), track({ title: `No file`, Media: [] }), track({ title: `Two`, parentTitle: `The Album (Remaster)` })]
    });
    expect(album).toMatchObject({ id: `42`, title: `The Album`, artist: `Album Artist`, image: `/api/plex/art?path=${encodeURIComponent(`/library/metadata/42/thumb/1700000000`)}` });
    expect(album.tracks.map(t => [t.title, t.album])).toEqual([[`One`, `The Album`], [`Two`, `The Album`]]);
  });

  it(`sorts tracks by disc and track number`, () => {
    const album = toAlbumDetail(`42`, {
      Metadata: [track({ title: `Disc 2 one`, parentIndex: 2, index: 1 }), track({ title: `Two`, parentIndex: 1, index: 2 }), track({ title: `One`, parentIndex: 1, index: 1 })]
    });
    expect(album.tracks.map(t => t.title)).toEqual([`One`, `Two`, `Disc 2 one`]);
  });

  it(`falls back to the container title`, () => {
    const album = toAlbumDetail(`42`, { title2: `Fallback`, title1: `Someone`, Metadata: [] });
    expect(album).toMatchObject({ title: `Fallback`, artist: `Someone`, image: null, tracks: [] });
  });
});

describe(`mergeTracks`, () => {
  const t = id => ({ id, title: id });

  it(`keeps name matches first, then album tracks, each song once`, () => {
    expect(mergeTracks([t(`a`), t(`b`)], [[t(`b`), t(`c`)], [t(`d`)]], 10).map(x => x.id)).toEqual([`a`, `b`, `c`, `d`]);
  });

  it(`stops at the limit`, () => {
    expect(mergeTracks([t(`a`)], [[t(`b`), t(`c`)]], 2).map(x => x.id)).toEqual([`a`, `b`]);
  });

  it(`works with no albums`, () => {
    expect(mergeTracks([t(`a`)], [], 5).map(x => x.id)).toEqual([`a`]);
  });
});

describe("orderBases", () => {
  const bases = ["http://home:32400", "http://public:11891"];
  it("tries the address that answered last first", () => {
    expect(orderBases(bases, "http://public:11891")).toEqual(["http://public:11891", "http://home:32400"]);
  });
  it("keeps the configured order otherwise", () => {
    expect(orderBases(bases, "http://gone")).toEqual(bases);
  });
});
