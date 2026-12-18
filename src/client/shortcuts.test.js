import { describe, expect, it } from "vitest";
import { carriesLink, droppedUrl, shortcutFor, wheelVolume } from "./shortcuts";

const el = (tagName, attrs = {}) => ({ tagName, isContentEditable: !!attrs.editable, getAttribute: name => attrs[name] || null });
const key = (k, extra = {}) => ({ key: k, code: k === " " ? "Space" : k, target: el("BODY"), ...extra });
const host = { isHost: true, canPause: true };
const guest = { isHost: false, canPause: false };

describe("shortcutFor", () => {
  it("maps keys for hosts", () => {
    expect(shortcutFor(key(" "), host)).toBe("playPause");
    expect(shortcutFor(key("ArrowRight"), host)).toBe("next");
    expect(shortcutFor(key("ArrowLeft"), host)).toBe("prev");
    expect(shortcutFor(key("/"), host)).toBe("search");
  });

  it("keeps skipping and pausing to the people allowed", () => {
    expect(shortcutFor(key(" "), guest)).toBe(null);
    expect(shortcutFor(key("ArrowRight"), guest)).toBe(null);
    expect(shortcutFor(key(" "), { isHost: false, canPause: true })).toBe("playPause");
    expect(shortcutFor(key("/"), guest)).toBe("search");
  });

  it("stays out of the way while typing", () => {
    expect(shortcutFor(key(" ", { target: el("INPUT") }), host)).toBe(null);
    expect(shortcutFor(key("/", { target: el("TEXTAREA") }), host)).toBe(null);
    expect(shortcutFor(key("ArrowLeft", { target: el("DIV", { editable: true }) }), host)).toBe(null);
  });

  it("ignores modifiers and held keys", () => {
    expect(shortcutFor(key(" ", { ctrlKey: true }), host)).toBe(null);
    expect(shortcutFor(key("ArrowRight", { metaKey: true }), host)).toBe(null);
    expect(shortcutFor(key("ArrowRight", { altKey: true }), host)).toBe(null);
    expect(shortcutFor(key("ArrowRight", { shiftKey: true }), host)).toBe(null);
    expect(shortcutFor(key(" ", { repeat: true }), host)).toBe(null);
  });

  it("leaves focused controls alone", () => {
    expect(shortcutFor(key(" ", { target: el("BUTTON") }), host)).toBe(null);
    expect(shortcutFor(key("ArrowRight", { target: el("DIV", { role: "slider" }) }), host)).toBe(null);
    expect(shortcutFor(key("/", { target: el("BUTTON") }), host)).toBe("search");
  });
});

describe("droppedUrl", () => {
  const data = map => type => map[type] || "";

  it("reads a uri-list and skips comments", () => {
    expect(droppedUrl(data({ "text/uri-list": "# from a page\r\nhttps://youtu.be/abc" }))).toBe("https://youtu.be/abc");
  });

  it("falls back to plain text", () => {
    expect(droppedUrl(data({ "text/plain": "  https://open.spotify.com/track/1  " }))).toBe("https://open.spotify.com/track/1");
  });

  it("ignores text that isn't a link", () => {
    expect(droppedUrl(data({ "text/plain": "hello there" }))).toBe(null);
    expect(droppedUrl(data({}))).toBe(null);
  });
});

describe("carriesLink", () => {
  it("accepts links but not files", () => {
    expect(carriesLink(["text/uri-list", "text/plain"])).toBe(true);
    expect(carriesLink(["text/plain"])).toBe(true);
    expect(carriesLink(["Files", "text/uri-list"])).toBe(false);
    expect(carriesLink([])).toBe(false);
  });
});

describe("wheelVolume", () => {
  it("scrolls up for louder and clamps", () => {
    expect(wheelVolume(50, -100)).toBe(55);
    expect(wheelVolume(50, 100)).toBe(45);
    expect(wheelVolume(98, -1)).toBe(100);
    expect(wheelVolume(2, 1)).toBe(0);
    expect(wheelVolume(40, 0)).toBe(40);
  });
});
