import { describe, expect, it } from "vitest";
import { linkKind } from "./linkKind";

const label = text => linkKind(text)?.label;

describe("linkKind", () => {
  it("is null for ordinary searches", () => {
    expect(linkKind("daft punk")).toBeNull();
    expect(linkKind("")).toBeNull();
    expect(linkKind("youtube.com/watch?v=1")).toBeNull();
    expect(linkKind("https://exa mple.com")).toBeNull();
    expect(linkKind("ftp://example.com/a.mp3")).toBeNull();
  });
  it("tells YouTube playlists from videos", () => {
    expect(label("https://www.youtube.com/playlist?list=PLabc")).toBe("YouTube playlist");
    expect(label("https://www.youtube.com/watch?v=abc&list=PLabc")).toBe("YouTube playlist");
    expect(label("https://music.youtube.com/playlist?list=PLabc")).toBe("YouTube Music playlist");
    expect(label("https://www.youtube.com/watch?v=abc")).toBe("YouTube video");
    expect(label("https://youtu.be/abc")).toBe("YouTube video");
    expect(label("https://music.youtube.com/watch?v=abc")).toBe("YouTube Music song");
  });
  it("treats auto mixes as single videos", () => {
    expect(label("https://www.youtube.com/watch?v=abc&list=RDabc")).toBe("YouTube video");
  });
  it("names SoundCloud, Bandcamp and the rest", () => {
    expect(label("https://soundcloud.com/a/b")).toBe("SoundCloud link");
    expect(label("https://artist.bandcamp.com/track/x")).toBe("Bandcamp link");
    expect(label("  https://example.com/a.mp3 ")).toBe("Web link");
  });
  it("flags Spotify links as unsupported", () => {
    expect(linkKind("https://open.spotify.com/track/abc").unsupported).toBe(true);
    expect(linkKind("https://example.com/a.mp3").unsupported).toBeUndefined();
  });
  it("marks what can bring many songs", () => {
    expect(linkKind("https://www.youtube.com/playlist?list=PLabc").playlist).toBe(true);
    expect(linkKind("https://example.com/a.mp3").playlist).toBe(false);
  });
});
