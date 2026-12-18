import { describe, expect, it } from "vitest";
import { liteArt } from "./artSize";

describe(`liteArt`, () => {
  it(`shrinks Deezer covers`, () => {
    expect(liteArt(`https://cdn-images.dzcdn.net/images/cover/abc/1000x1000-000000-80-0-0.jpg`)).toBe(`https://cdn-images.dzcdn.net/images/cover/abc/600x600-000000-80-0-0.jpg`);
  });

  it(`shrinks iTunes covers`, () => {
    expect(liteArt(`https://is1.mzstatic.com/image/thumb/x/1000x1000bb.jpg`)).toBe(`https://is1.mzstatic.com/image/thumb/x/600x600bb.jpg`);
  });

  it(`keeps YouTube thumbnails, the smaller ones are letterboxed`, () => {
    expect(liteArt(`https://i.ytimg.com/vi/abc/maxresdefault.jpg`)).toBe(`https://i.ytimg.com/vi/abc/maxresdefault.jpg`);
  });

  it(`leaves small and unknown urls alone`, () => {
    expect(liteArt(`https://x/300x300bb.jpg`)).toBe(`https://x/300x300bb.jpg`);
    expect(liteArt(`/api/plex/art?path=1`)).toBe(`/api/plex/art?path=1`);
    expect(liteArt(``)).toBe(``);
    expect(liteArt(undefined)).toBe(undefined);
  });
});
