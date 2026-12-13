import { describe, expect, it } from "vitest";
import { albumFromResponse, hasAlbums } from "./albumTools";

describe("hasAlbums", () => {
  it("is on for ytmusic, deezer and plex only", () => {
    expect(["ytmusic", "deezer", "plex"].every(hasAlbums)).toBe(true);
    expect(hasAlbums("youtube")).toBe(false);
    expect(hasAlbums("soundcloud")).toBe(false);
  });
});

describe("albumFromResponse", () => {
  const track = (id, n) => ({ id, title: `Song ${n}`, artist: "Band", album: "Record", image: null, lengthS: 100, source: "deezer" });

  it("builds a remote album with every track in order", () => {
    const album = albumFromResponse({ id: "1", title: "Record", artist: "Band", image: "/c.png", tracks: [track("a", 1), track("b", 2)] });
    expect(album.remote).toBe(true);
    expect(album.Name).toBe("Record");
    expect(album.Artist).toBe("Band");
    expect(album.Songs.map(s => s.Name)).toEqual(["Song 1", "Song 2"]);
  });

  it("keeps tracks whose album name is spelled differently", () => {
    const album = albumFromResponse({ title: "Record", artist: "Band", image: null, tracks: [{ ...track("a", 1), album: "Record (Deluxe)" }] });
    expect(album.Songs).toHaveLength(1);
    expect(album.Songs[0].Album).toBe("Record");
  });

  it("copes with no tracks", () => {
    expect(albumFromResponse({ title: "Record", artist: "Band", image: null }).Songs).toEqual([]);
  });
});
