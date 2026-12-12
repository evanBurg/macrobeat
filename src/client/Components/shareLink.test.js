import { describe, it, expect } from "vitest";
import { shareLink } from "./shareLink";

describe("shareLink", () => {
  it("builds public links for hosted services", () => {
    expect(shareLink({ Type: "youtube", ID: "abc123" })).toBe("https://www.youtube.com/watch?v=abc123");
    expect(shareLink({ Type: "deezer", ID: "42" })).toBe("https://www.deezer.com/track/42");
    expect(shareLink({ Type: "spotify", ID: "6rq" })).toBe("https://open.spotify.com/track/6rq");
  });

  it("passes through http(s) ids for url-based types", () => {
    expect(shareLink({ Type: "soundcloud", ID: "https://soundcloud.com/a/b" })).toBe("https://soundcloud.com/a/b");
    expect(shareLink({ Type: "bandcamp", ID: "http://a.bandcamp.com/track/x" })).toBe("http://a.bandcamp.com/track/x");
    expect(shareLink({ Type: "url", ID: "https://example.com/a.mp3" })).toBe("https://example.com/a.mp3");
  });

  it("returns null when there is nothing safe to share", () => {
    expect(shareLink({ Type: "url", ID: "javascript:alert(1)" })).toBeNull();
    expect(shareLink({ Type: "url", ID: "file:///a.mp3" })).toBeNull();
    expect(shareLink({ Type: "soundcloud", ID: "12345" })).toBeNull();
    expect(shareLink({ Type: "other", ID: "x" })).toBeNull();
    expect(shareLink({ Type: "youtube" })).toBeNull();
    expect(shareLink(null)).toBeNull();
  });
});
