import { describe, expect, it } from "vitest";
import { mentionNotice, mentions, shouldNotify, songNotice } from "./desktopNotify";

describe("shouldNotify", () => {
  it("needs the toggle, a hidden tab and permission", () => {
    expect(shouldNotify({ enabled: true, hidden: true, permission: "granted" })).toBe(true);
    expect(shouldNotify({ enabled: false, hidden: true, permission: "granted" })).toBe(false);
    expect(shouldNotify({ enabled: true, hidden: false, permission: "granted" })).toBe(false);
    expect(shouldNotify({ enabled: true, hidden: true, permission: "default" })).toBe(false);
  });
});

describe("songNotice", () => {
  const song = { queueId: 2, Name: "Song", Artist: "Artist", addedBy: "me" };

  it("announces your song when it starts", () => {
    expect(songNotice(1, song, "me")).toBe("Your song is on: Song - Artist");
    expect(songNotice(null, { ...song, Artist: "" }, "me")).toBe("Your song is on: Song");
  });

  it("stays quiet for the same song or someone else's", () => {
    expect(songNotice(2, song, "me")).toBe(null);
    expect(songNotice(1, song, "you")).toBe(null);
    expect(songNotice(1, null, "me")).toBe(null);
  });
});

describe("mentions", () => {
  it("finds @name anywhere, ignoring case", () => {
    expect(mentions("hey @Kev look", "kev")).toBe(true);
    expect(mentions("@kev", "Kev")).toBe(true);
    expect(mentions("@Mary Jane hi", "Mary Jane")).toBe(true);
  });

  it("needs a whole name after the @", () => {
    expect(mentions("hey kev", "Kev")).toBe(false);
    expect(mentions("@kevin", "Kev")).toBe(false);
    expect(mentions("me@kev.com", "kev")).toBe(false);
    expect(mentions("hi", "")).toBe(false);
  });

  it("copes with names that look like regex", () => {
    expect(mentions("@a.b+ yo", "a.b+")).toBe(true);
    expect(mentions("@axb yo", "a.b")).toBe(false);
  });
});

describe("mentionNotice", () => {
  const me = { id: "me", name: "Kev" };

  it("builds a notice for a mention", () => {
    expect(mentionNotice({ from: "x", text: "@kev hi" }, me, "Ann")).toEqual({ title: "Ann mentioned you", body: "@kev hi" });
  });

  it("skips your own messages and plain chat", () => {
    expect(mentionNotice({ from: "me", text: "@kev" }, me, "Kev")).toBe(null);
    expect(mentionNotice({ from: "x", text: "hello" }, me, "Ann")).toBe(null);
  });
});
