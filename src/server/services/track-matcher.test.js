import { describe, it, expect, beforeEach, vi } from "vitest";

vi.mock(`yt-search`, () => ({ default: vi.fn() }));

const { default: yts } = await import(`yt-search`);
const { SpotifyCache } = await import(`../models/index.js`);
const { scoreCandidate, resolveToYouTube } = await import(`./track-matcher.js`);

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
  yts.mockReset();
  yts.mockResolvedValue({ videos: candidates });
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
  it(`searches, stores the winner and returns its URL`, async () => {
    expect(await resolveToYouTube(track)).toBe(`https://www.youtube.com/watch?v=right`);
    expect(yts).toHaveBeenCalledWith(`M83 - Midnight City`);
    expect(SpotifyCache.getResolution(`sp1`)).toBe(`right`);
  });

  it(`uses a stored resolution without searching`, async () => {
    SpotifyCache.setResolution(`known`, `abc123`);
    expect(await resolveToYouTube({ ...track, ID: `known` })).toBe(`https://www.youtube.com/watch?v=abc123`);
    expect(yts).not.toHaveBeenCalled();
  });

  it(`returns null and stores nothing when every candidate is junk`, async () => {
    yts.mockResolvedValue({ videos: [video(`a`, `Cooking pasta tutorial`, 900), video(`b`, `Cat compilation`, 30)] });
    expect(await resolveToYouTube({ ...track, ID: `junk` })).toBeNull();
    expect(SpotifyCache.getResolution(`junk`)).toBeNull();
  });

  it(`returns null when nothing is found`, async () => {
    yts.mockResolvedValue({ videos: [] });
    expect(await resolveToYouTube({ ...track, ID: `none` })).toBeNull();
  });
});
