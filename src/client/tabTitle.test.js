import { describe, expect, it } from "vitest";
import { APP_TITLE, tabTitle } from "./tabTitle";

describe("tabTitle", () => {
  it("falls back to the app name", () => {
    expect(tabTitle(null, true)).toBe(APP_TITLE);
    expect(tabTitle({}, false)).toBe(APP_TITLE);
  });

  it("marks a playing song", () => {
    expect(tabTitle({ Name: "Song", Artist: "Artist" }, true)).toBe("▶ Song - Artist");
  });

  it("drops the marker while paused", () => {
    expect(tabTitle({ Name: "Song", Artist: "Artist" }, false)).toBe("Song - Artist");
  });

  it("skips a missing artist", () => {
    expect(tabTitle({ Name: "Song" }, true)).toBe("▶ Song");
  });
});
