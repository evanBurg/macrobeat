import { describe, it, expect, vi } from "vitest";

const search = vi.fn();
vi.mock(`./youtube-music-service.js`, () => ({ getInnertube: async () => ({ search }) }));

const { isSong, formatVideo, search: searchYoutube } = await import(`./youtube-service.js`);

const video = (id, seconds, extra = {}) => ({
  type: `Video`,
  id,
  title: { toString: () => `Title ${id}` },
  author: { name: `Channel` },
  duration: { seconds },
  thumbnails: [{ url: `http://thumb/${id}` }],
  ...extra
});

describe(`isSong`, () => {
  it(`drops live streams, mixes and anything with no length`, () => {
    expect(isSong({ seconds: 200 })).toBe(true);
    expect(isSong({ seconds: 3631 })).toBe(false);
    expect(isSong({ seconds: 0 })).toBe(false);
    expect(isSong({ seconds: 200, live: true })).toBe(false);
  });
});

describe(`youtube search`, () => {
  it(`formats videos`, () => {
    expect(formatVideo(video(`a`, 200))).toEqual({ id: `a`, title: `Title a`, artist: `Channel`, image: `http://thumb/a`, lengthS: 200, source: `youtube` });
  });

  it(`skips non-songs and non-videos, and pages on for more`, async () => {
    const second = { results: [video(`d`, 180), video(`e`, 180)], has_continuation: false };
    search.mockResolvedValue({
      results: [video(`a`, 200), video(`mix`, 7200), { type: `Channel`, id: `ch` }, video(`b`, 190, { is_live: true }), video(`c`, 210)],
      has_continuation: true,
      getContinuation: async () => second
    });
    expect((await searchYoutube(`q`, 4)).map(v => v.id)).toEqual([`a`, `c`, `d`, `e`]);
  });
});
