import { describe, it, expect } from "vitest";
import { validAlbumId } from "./album-ids.js";

describe(`validAlbumId`, () => {
  it(`takes digits for deezer and plex`, () => {
    expect(validAlbumId(`deezer`, `302127`)).toBe(true);
    expect(validAlbumId(`plex`, `4521`)).toBe(true);
    expect(validAlbumId(`plex`, `45/21`)).toBe(false);
    expect(validAlbumId(`deezer`, `12a`)).toBe(false);
    expect(validAlbumId(`deezer`, ``)).toBe(false);
  });

  it(`takes browse ids for ytmusic`, () => {
    expect(validAlbumId(`ytmusic`, `MPREb_abc-123_X`)).toBe(true);
    expect(validAlbumId(`ytmusic`, `../x`)).toBe(false);
    expect(validAlbumId(`ytmusic`, `a`.repeat(65))).toBe(false);
  });

  it(`rejects unknown services and non-strings`, () => {
    expect(validAlbumId(`spotify`, `123`)).toBe(false);
    expect(validAlbumId(`__proto__`, `123`)).toBe(false);
    expect(validAlbumId(`deezer`, 123)).toBe(false);
  });
});
