import { describe, expect, it } from "vitest";
import { hasLyrics, lineAt, lyricsUrl, nextLine } from "./lyricsTools";

const synced = [
  { timeMs: 1000, line: "one" },
  { timeMs: 3000, line: "" },
  { timeMs: 5000, line: "three" },
  { timeMs: 8000, line: "four" }
];

describe("lineAt", () => {
  it("is -1 before the first line", () => {
    expect(lineAt(synced, 0)).toBe(-1);
    expect(lineAt(synced, 999)).toBe(-1);
  });
  it("finds the last line that started", () => {
    expect(lineAt(synced, 1000)).toBe(0);
    expect(lineAt(synced, 2999)).toBe(0);
    expect(lineAt(synced, 3000)).toBe(1);
    expect(lineAt(synced, 7999)).toBe(2);
    expect(lineAt(synced, 999999)).toBe(3);
  });
  it("copes with nothing to look up", () => {
    expect(lineAt(null, 5000)).toBe(-1);
    expect(lineAt([], 5000)).toBe(-1);
    expect(lineAt(synced, NaN)).toBe(-1);
  });
});

describe("nextLine", () => {
  it("skips instrumental gaps", () => {
    expect(nextLine(synced, 0)).toBe("three");
    expect(nextLine(synced, 2)).toBe("four");
    expect(nextLine(synced, 3)).toBe("");
    expect(nextLine(synced, -1)).toBe("one");
  });
});

describe("hasLyrics", () => {
  it("accepts synced or plain text", () => {
    expect(hasLyrics({ synced, plain: null })).toBe(true);
    expect(hasLyrics({ synced: null, plain: "la la" })).toBe(true);
    expect(hasLyrics({ synced: null, plain: "  " })).toBe(false);
    expect(hasLyrics({ synced: [], plain: null })).toBe(false);
    expect(hasLyrics(null)).toBe(false);
  });
});

describe("lyricsUrl", () => {
  it("asks by queue id", () => {
    expect(lyricsUrl({ queueId: "a b" })).toBe("/api/lyrics?queueId=a%20b");
    expect(lyricsUrl({})).toBeNull();
    expect(lyricsUrl(null)).toBeNull();
  });
});
