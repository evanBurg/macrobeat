import { describe, it, expect, beforeEach, vi } from "vitest";

vi.mock(`./youtube-service.js`, () => ({ search: vi.fn() }));
vi.mock(`./youtube-music-service.js`, () => ({ findSong: vi.fn() }));

const { search } = await import(`./youtube-service.js`);
const found = videos => search.mockResolvedValue(videos.map(v => ({ id: v.videoId, title: v.title, lengthS: v.seconds })));
const { findSong } = await import(`./youtube-music-service.js`);
const { MetadataCache } = await import(`../models/index.js`);
const { scoreCandidate, resolveToYouTube, matchToYouTube, rematchToYouTube } = await import(`./track-matcher.js`);

const track = { ID: `sp1`, Type: `spotify`, Name: `Midnight City`, Artist: `M83`, Length: 244 };
const video = (videoId, title, seconds) => ({ videoId, title, seconds });

const candidates = [
  video(`live`, `M83 - Midnight City (Live at Coachella)`, 244),
  video(`short`, `M83 - Midnight City`, 120),
  video(`right`, `M83 - Midnight City (Official Video)`, 243),
  video(`cover`, `Midnight City cover by someone`, 244),
  video(`other`, `Totally Different Song`, 244)
];

beforeEach(() => {
  vi.spyOn(console, `log`).mockImplementation(() => {});
  findSong.mockReset();
  findSong.mockResolvedValue(null);
  search.mockReset();
  found(candidates);
});

describe(`scoreCandidate`, () => {
  it(`prefers the right video over a live one or a duration mismatch`, () => {
    const score = id => scoreCandidate(track, candidates.find(c => c.videoId === id));
    expect(score(`right`)).toBeGreaterThan(score(`live`));
    expect(score(`right`)).toBeGreaterThan(score(`short`));
    expect(score(`right`)).toBeGreaterThan(score(`cover`));
    expect(score(`right`)).toBeGreaterThan(score(`other`));
  });

  it(`decays the duration bonus from 5 seconds to 30`, () => {
    const at = seconds => scoreCandidate(track, video(`x`, track.Name, seconds));
    expect(at(244 + 5)).toBe(at(244));
    expect(at(244 + 5)).toBeGreaterThan(at(244 + 15));
    expect(at(244 + 15)).toBeGreaterThan(at(244 + 29));
    expect(at(244 + 30)).toBe(at(244 + 90));
  });

  it(`does not penalize live when the Spotify title is live too`, () => {
    const live = { ...track, Name: `Midnight City (Live)` };
    const plain = video(`x`, `Midnight City (Live)`, 244);
    expect(scoreCandidate(live, plain)).toBeGreaterThan(1);
  });
});

describe(`resolveToYouTube`, () => {
  it(`falls back to a YouTube search, stores the winner and returns its URL`, async () => {
    expect(await resolveToYouTube(track)).toBe(`https://www.youtube.com/watch?v=right`);
    expect(findSong).toHaveBeenCalledWith({ artist: `M83`, title: `Midnight City`, durationS: 244, exclude: [] });
    expect(search).toHaveBeenCalledWith(`M83 - Midnight City`, 20);
    expect(MetadataCache.getResolution(`spotify`, `sp1`)).toBe(`right`);
  });

  it(`prefers the YouTube Music match and skips the YouTube search`, async () => {
    findSong.mockResolvedValue(`ytm1`);
    expect(await resolveToYouTube({ ...track, Type: `deezer`, ID: `dz1` })).toBe(`https://www.youtube.com/watch?v=ytm1`);
    expect(search).not.toHaveBeenCalled();
    expect(MetadataCache.getResolution(`deezer`, `dz1`)).toBe(`ytm1`);
  });

  it(`falls back to YouTube when YouTube Music fails`, async () => {
    findSong.mockRejectedValue(new Error(`offline`));
    expect(await resolveToYouTube({ ...track, ID: `err` })).toBe(`https://www.youtube.com/watch?v=right`);
  });

  it(`keeps resolutions apart by type`, async () => {
    findSong.mockResolvedValue(`ytm2`);
    await resolveToYouTube({ ...track, Type: `deezer`, ID: `same` });
    expect(MetadataCache.getResolution(`spotify`, `same`)).toBeNull();
  });

  it(`uses a stored resolution without searching`, async () => {
    MetadataCache.setResolution(`spotify`, `known`, `abc123`);
    expect(await resolveToYouTube({ ...track, ID: `known` })).toBe(`https://www.youtube.com/watch?v=abc123`);
    expect(findSong).not.toHaveBeenCalled();
    expect(search).not.toHaveBeenCalled();
  });

  it(`returns null and stores nothing when every candidate is junk`, async () => {
    found([video(`a`, `Cooking pasta tutorial`, 900), video(`b`, `Cat compilation`, 30)]);
    expect(await resolveToYouTube({ ...track, ID: `junk` })).toBeNull();
    expect(MetadataCache.getResolution(`spotify`, `junk`)).toBeNull();
  });

  it(`returns null when nothing is found`, async () => {
    found([]);
    expect(await resolveToYouTube({ ...track, ID: `none` })).toBeNull();
  });
});

describe(`matchToYouTube`, () => {
  it(`works on any { Artist, Name, Length }`, async () => {
    expect(await matchToYouTube({ Artist: `M83`, Name: `Midnight City`, Length: 244 })).toBe(`right`);
  });
});

describe(`rematchToYouTube`, () => {
  it(`skips the failed video and stores the replacement`, async () => {
    findSong.mockResolvedValue(`next`);
    const url = await rematchToYouTube({ ...track, ID: `rematch` }, `https://www.youtube.com/watch?v=bad`);
    expect(findSong).toHaveBeenCalledWith({ artist: `M83`, title: `Midnight City`, durationS: 244, exclude: [`bad`] });
    expect(url).toBe(`https://www.youtube.com/watch?v=next`);
    expect(MetadataCache.getResolution(`spotify`, `rematch`)).toBe(`next`);
  });

  it(`never offers the failed video again from the YouTube search`, async () => {
    found([video(`right`, `M83 - Midnight City (Official Video)`, 243)]);
    expect(await rematchToYouTube({ ...track, ID: `rematch2` }, `https://www.youtube.com/watch?v=right`)).toBeNull();
  });
});
