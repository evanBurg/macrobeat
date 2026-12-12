import { describe, it, expect, vi } from "vitest";
import { classifyUrl, linkToTracks, urlTrack, MAX_PLAYLIST_SONGS, SPOTIFY_MESSAGE } from "./link-queue.js";

describe(`classifyUrl`, () => {
  it(`recognizes YouTube and YouTube Music playlists`, () => {
    expect(classifyUrl(`https://www.youtube.com/playlist?list=PLabc123`)).toMatchObject({ kind: `youtube-playlist`, listId: `PLabc123` });
    expect(classifyUrl(`https://music.youtube.com/playlist?list=OLAK5uy_xyz`)).toMatchObject({ kind: `youtube-playlist`, listId: `OLAK5uy_xyz` });
    expect(classifyUrl(`https://www.youtube.com/watch?v=dQw4w9WgXcQ&list=PLabc123&index=2`)).toMatchObject({ kind: `youtube-playlist`, listId: `PLabc123` });
    expect(classifyUrl(`  https://m.youtube.com/playlist?list=PLabc123  `).kind).toBe(`youtube-playlist`);
  });

  it(`treats auto-mixes and private lists as a single video`, () => {
    [`RDdQw4w9WgXcQ`, `RDMMabc`, `UUabc`, `LM`, `FLabc`, `WL`].forEach(list =>
      expect(classifyUrl(`https://www.youtube.com/watch?v=dQw4w9WgXcQ&list=${list}`).kind, list).toBe(`single`)
    );
  });

  it(`treats single videos and other sites as single links`, () => {
    [
      `https://www.youtube.com/watch?v=dQw4w9WgXcQ`,
      `https://youtu.be/dQw4w9WgXcQ?list=PLnotreal`,
      `https://soundcloud.com/artist/track`,
      `https://artist.bandcamp.com/track/song`,
      `https://example.com/audio.mp3`
    ].forEach(url => expect(classifyUrl(url).kind, url).toBe(`single`));
  });

  it(`rejects anything that is not an http(s) link`, () => {
    [``, `hello`, `file:///etc/passwd`, `javascript:alert(1)`, null, 5].forEach(value => expect(classifyUrl(value).kind, String(value)).toBe(`invalid`));
  });
});

describe(`linkToTracks`, () => {
  it(`expands a playlist into youtube tracks, dropping private and deleted videos`, async () => {
    const playlistOf = vi.fn(async () => ({
      title: `Road trip`,
      entries: [
        { id: `a1`, title: `One`, channel: `Band - Topic`, duration: 200.4 },
        { id: `b2`, title: `[Private video]` },
        { id: `c3`, title: `[Deleted video]` },
        { id: `d4`, title: `Four`, uploader: `Someone`, duration: 100 }
      ]
    }));
    const result = await linkToTracks(`https://www.youtube.com/watch?v=x&list=PLabc`, { playlistOf });
    expect(playlistOf).toHaveBeenCalledWith(`https://www.youtube.com/playlist?list=PLabc`, MAX_PLAYLIST_SONGS);
    expect(result.playlist).toBe(`Road trip`);
    expect(result.tracks).toEqual([
      expect.objectContaining({ ID: `a1`, Type: `youtube`, Name: `One`, Artist: `Band`, Length: 200 }),
      expect.objectContaining({ ID: `d4`, Artist: `Someone`, Length: 100 })
    ]);
  });

  it(`caps playlists at 100 songs and reports empty ones`, async () => {
    const entries = Array.from({ length: 150 }, (_, i) => ({ id: `v${i}`, title: `T${i}` }));
    expect((await linkToTracks(`https://www.youtube.com/playlist?list=PLabc`, { playlistOf: async () => ({ entries }) })).tracks).toHaveLength(100);
    expect(await linkToTracks(`https://www.youtube.com/playlist?list=PLabc`, { playlistOf: async () => ({ entries: [] }) })).toMatchObject({ type: `error` });
  });

  it(`queues single links like a pasted url track`, async () => {
    expect(await linkToTracks(`https://soundcloud.com/a/b`)).toEqual({ tracks: [urlTrack(`https://soundcloud.com/a/b`)] });
  });

  it(`turns Spotify links away instead of queueing something that won't play`, async () => {
    expect(await linkToTracks(`https://open.spotify.com/track/abc`)).toEqual({ message: SPOTIFY_MESSAGE, type: `error` });
    expect(await linkToTracks(`https://spotify.link/xyz`)).toMatchObject({ type: `error` });
  });

  it(`says so for things that are not links`, async () => {
    expect(await linkToTracks(`nope`)).toMatchObject({ type: `error` });
  });
});
