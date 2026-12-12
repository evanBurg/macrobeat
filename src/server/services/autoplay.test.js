import { describe, it, expect, beforeEach, vi } from "vitest";
import { createAutoplay, createVideoIdOf, RECENT_MS } from "./autoplay.js";

const song = (videoId, extra = {}) => ({ videoId, title: `Title ${videoId}`, artists: [`Band`], album: `LP`, durationS: 180, image: `img`, ...extra });
const last = { ID: `seed`, Type: `youtube`, Name: `Seed`, Artist: `Band`, Length: 200 };

let related;
let recent;
let resolutions;
let autoplay;
const make = (extra = {}) =>
  createAutoplay({
    related,
    recentKeys: recent,
    resolution: (type, id) => resolutions[`${type}:${id}`] ?? null,
    match: vi.fn(async () => null),
    now: () => 10_000_000,
    ...extra
  });

beforeEach(() => {
  related = vi.fn(async () => [song(`seed`), song(`a`), song(`b`), song(`c`)]);
  recent = vi.fn(() => []);
  resolutions = {};
  autoplay = make();
  vi.spyOn(console, `log`).mockImplementation(() => {});
});

describe(`autoplay pick`, () => {
  it(`returns the first related song as an autoplay track, skipping the seed itself`, async () => {
    expect(await autoplay.pick({ last })).toEqual({
      ID: `a`,
      Type: `youtube`,
      Name: `Title a`,
      Artist: `Band`,
      Album: `LP`,
      Image: `img`,
      Length: 180,
      autoplay: true
    });
    expect(related).toHaveBeenCalledWith(`seed`);
  });

  it(`skips songs played in the last two hours`, async () => {
    recent.mockReturnValue([`youtube:a`, `youtube:b`]);
    expect((await autoplay.pick({ last })).ID).toBe(`c`);
    expect(recent).toHaveBeenCalledWith(10_000_000 - RECENT_MS);
  });

  it(`skips songs already in the queue`, async () => {
    const queued = [{ ID: `a`, Type: `youtube` }, { ID: `b`, Type: `youtube` }];
    expect((await autoplay.pick({ last, queued })).ID).toBe(`c`);
  });

  it(`compares Spotify and Deezer history entries through their resolved YouTube id`, async () => {
    resolutions = { "spotify:sp1": `a`, "deezer:dz1": `b` };
    recent.mockReturnValue([`spotify:sp1`]);
    const queued = [{ ID: `dz1`, Type: `deezer` }];
    expect((await autoplay.pick({ last, queued })).ID).toBe(`c`);
  });

  it(`resolves a Spotify seed through the resolution cache`, async () => {
    resolutions = { "spotify:sp9": `seedvid` };
    await autoplay.pick({ last: { ID: `sp9`, Type: `spotify`, Name: `X`, Artist: `Y`, Length: 100 } });
    expect(related).toHaveBeenCalledWith(`seedvid`);
  });

  it(`falls back to matching when nothing is cached, and reads YouTube urls`, async () => {
    const match = vi.fn(async () => `matched`);
    await make({ match }).pick({ last: { ID: `dz2`, Type: `deezer`, Name: `X`, Artist: `Y`, Length: 100 } });
    expect(related).toHaveBeenCalledWith(`matched`);
    await autoplay.pick({ last: { ID: `https://youtu.be/abc123`, Type: `url`, Name: `u` } });
    expect(related).toHaveBeenCalledWith(`abc123`);
  });

  it(`gives up quietly when everything is filtered, there is no seed, or the lookup fails`, async () => {
    recent.mockReturnValue([`youtube:a`, `youtube:b`, `youtube:c`]);
    expect(await autoplay.pick({ last })).toBeNull();
    expect(await autoplay.pick({ last: { ID: `https://example.com/x.mp3`, Type: `url`, Name: `u` } })).toBeNull();
    related.mockRejectedValue(new Error(`blocked`));
    recent.mockReturnValue([]);
    expect(await autoplay.pick({ last })).toBeNull();
  });
});

describe(`similar`, () => {
  it(`lists related songs as plain tracks without the seed, repeats or untitled ones`, async () => {
    related.mockResolvedValue([song(`seed`), song(`a`), song(`a`), song(`x`, { title: `` }), song(`b`)]);
    const found = await autoplay.similar(last);
    expect(found.map(t => t.ID)).toEqual([`a`, `b`]);
    expect(found[0]).toEqual({ ID: `a`, Type: `youtube`, Name: `Title a`, Artist: `Band`, Album: `LP`, Image: `img`, Length: 180 });
    expect(related).toHaveBeenCalledWith(`seed`);
  });

  it(`stops at the limit`, async () => {
    related.mockResolvedValue(Array.from({ length: 30 }, (_, i) => song(`s${i}`)));
    expect(await autoplay.similar(last)).toHaveLength(20);
    expect(await autoplay.similar(last, 5)).toHaveLength(5);
  });

  it(`seeds Spotify tracks through the resolution cache and returns nothing without a seed`, async () => {
    resolutions = { "spotify:sp1": `seedvid` };
    await autoplay.similar({ ID: `sp1`, Type: `spotify`, Name: `X`, Artist: `Y` });
    expect(related).toHaveBeenCalledWith(`seedvid`);
    expect(await autoplay.similar({ ID: `https://example.com/x.mp3`, Type: `url`, Name: `u` })).toEqual([]);
  });

  it(`lets a failed lookup through`, async () => {
    related.mockRejectedValue(new Error(`blocked`));
    await expect(autoplay.similar(last)).rejects.toThrow(`blocked`);
  });
});

describe(`createVideoIdOf`, () => {
  it(`remembers fresh matches only`, async () => {
    const remember = vi.fn();
    const match = vi.fn(async () => `m1`);
    const idOf = createVideoIdOf({ resolution: (t, id) => (id === `c` ? `cached` : null), match, remember });
    expect(await idOf({ ID: `c`, Type: `deezer` })).toBe(`cached`);
    expect(await idOf({ ID: `n`, Type: `deezer`, Artist: `A`, Name: `N`, Length: 9 })).toBe(`m1`);
    expect(remember).toHaveBeenCalledTimes(1);
    expect(remember).toHaveBeenCalledWith(`deezer`, `n`, `m1`);
  });
});
