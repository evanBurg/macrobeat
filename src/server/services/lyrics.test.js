import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { parseLrc, pickBest, findLyrics, lyricsForTrack } from "./lyrics.js";
import { db } from "../models/db.js";

describe(`parseLrc`, () => {
  it(`parses minutes, seconds and fractions into milliseconds`, () => {
    expect(parseLrc(`[00:12.34] Hello\n[01:02.5]World\n[03:04]End`)).toEqual([
      { timeMs: 12340, line: `Hello` },
      { timeMs: 62500, line: `World` },
      { timeMs: 184000, line: `End` }
    ]);
  });

  it(`expands multiple timestamps on one line and sorts by time`, () => {
    expect(parseLrc(`[00:20.00]Again\n[00:05.00][00:20.00]Chorus`)).toEqual([
      { timeMs: 5000, line: `Chorus` },
      { timeMs: 20000, line: `Again` },
      { timeMs: 20000, line: `Chorus` }
    ]);
  });

  it(`ignores metadata tags and non-lyric lines, keeps blank gaps, handles CRLF and millisecond precision`, () => {
    expect(parseLrc(`[ar:Daft Punk]\n[ti:One More Time]\r\n[00:01.123]a\r\n[00:02.00]\nnoise`)).toEqual([
      { timeMs: 1123, line: `a` },
      { timeMs: 2000, line: `` }
    ]);
    expect(parseLrc(``)).toEqual([]);
    expect(parseLrc(null)).toEqual([]);
  });
});

const rec = (id, duration, extra = {}) => ({ id, duration, plainLyrics: `plain ${id}`, syncedLyrics: `[00:01.00]line ${id}`, instrumental: false, ...extra });

describe(`pickBest`, () => {
  it(`takes the closest duration within 3 seconds`, () => {
    expect(pickBest([rec(1, 330), rec(2, 322), rec(3, 321)], 320).id).toBe(3);
  });

  it(`rejects everything more than 3 seconds off`, () => {
    expect(pickBest([rec(1, 330), rec(2, 316)], 320)).toBeNull();
  });

  it(`prefers synced over plain even when the plain one is closer`, () => {
    expect(pickBest([rec(1, 320, { syncedLyrics: null }), rec(2, 322)], 320).id).toBe(2);
  });

  it(`skips instrumentals and empty records, and accepts any length when unknown`, () => {
    expect(pickBest([rec(1, 320, { instrumental: true }), rec(2, 320, { syncedLyrics: null, plainLyrics: `` })], 320)).toBeNull();
    expect(pickBest([rec(1, 999)], 0).id).toBe(1);
    expect(pickBest(null, 0)).toBeNull();
  });
});

const respond = body => ({ ok: true, status: 200, json: async () => body });
const missing = { ok: false, status: 404, json: async () => ({}) };

describe(`findLyrics`, () => {
  let fetchMock;
  beforeEach(() => {
    db.exec(`DELETE FROM metadata_cache`);
    fetchMock = vi.fn();
    vi.stubGlobal(`fetch`, fetchMock);
    vi.spyOn(console, `log`).mockImplementation(() => {});
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  const wanted = { artist: `Daft Punk`, title: `One More Time`, album: `Discovery`, durationS: 320 };

  it(`uses the exact lookup with the right query and user agent, and caches the hit`, async () => {
    fetchMock.mockResolvedValue(respond(rec(1, 320)));
    const first = await findLyrics(wanted);
    expect(first).toEqual({ synced: [{ timeMs: 1000, line: `line 1` }], plain: `plain 1`, source: `lrclib` });
    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toBe(`https://lrclib.net/api/get?artist_name=Daft+Punk&track_name=One+More+Time&album_name=Discovery&duration=320`);
    expect(options.headers[`User-Agent`]).toBe(`Macrobeat/2.0`);
    expect(await findLyrics(wanted)).toEqual(first);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it(`falls back to search with duration scoring when the exact lookup misses`, async () => {
    fetchMock.mockResolvedValueOnce(missing).mockResolvedValueOnce(respond([rec(1, 400), rec(2, 321)]));
    const result = await findLyrics({ ...wanted, title: `One More Time (Remastered)` });
    expect(result.plain).toBe(`plain 2`);
    expect(fetchMock.mock.calls[1][0]).toContain(`/api/search?q=Daft+Punk+One+More+Time+%28Remastered%29`);
  });

  it(`remembers misses without asking again`, async () => {
    fetchMock.mockResolvedValue(missing);
    const nothing = { synced: null, plain: null, source: `lrclib` };
    expect(await findLyrics({ ...wanted, title: `Nope` })).toEqual(nothing);
    expect(await findLyrics({ ...wanted, title: `Nope` })).toEqual(nothing);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it(`does not cache network failures`, async () => {
    fetchMock.mockRejectedValueOnce(new Error(`down`));
    await expect(findLyrics({ ...wanted, title: `Flaky` })).rejects.toThrow(`down`);
    fetchMock.mockResolvedValue(respond(rec(7, 320)));
    expect((await findLyrics({ ...wanted, title: `Flaky` })).plain).toBe(`plain 7`);
  });

  it(`searches by title alone when the artist is unknown and uses track fields`, async () => {
    fetchMock.mockResolvedValue(respond([rec(5, 200)]));
    const result = await lyricsForTrack({ Name: `Solo`, Artist: `Unknown`, Album: `Unknown`, Length: 200 });
    expect(result.plain).toBe(`plain 5`);
    expect(fetchMock.mock.calls[0][0]).toBe(`https://lrclib.net/api/search?q=Solo`);
  });
});
