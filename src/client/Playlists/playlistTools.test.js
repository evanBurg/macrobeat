import { describe, it, expect } from "vitest";
import { applyOrder, canEditPlaylist, chunk, collageTiles, createDayTools, dayStart, partLabel, reorderOrder, songListText, toTrack } from "./playlistTools";

const noon = (y, m, d) => new Date(y, m - 1, d, 12).getTime();
const tools = createDayTools("en-US");

describe("day labels", () => {
  const now = noon(2026, 12, 9);

  it("reads a day as local midnight", () => {
    expect(new Date(dayStart("2026-12-09")).getDate()).toBe(9);
    expect(new Date(dayStart("2026-12-09")).getHours()).toBe(0);
  });

  it("says Today and Yesterday, then the date", () => {
    expect(tools.dayName("2026-12-09", now)).toBe("Today");
    expect(tools.dayName("2026-12-08", now)).toBe("Yesterday");
    expect(tools.dayName("2026-12-06", now)).toBe("Sun, Dec 6");
  });

  it("handles month and year boundaries", () => {
    expect(tools.dayName("2026-11-30", noon(2026, 12, 1))).toBe("Yesterday");
    expect(tools.dayName("2025-12-31", noon(2026, 1, 1))).toBe("Yesterday");
  });
});

describe("expiry", () => {
  const now = noon(2026, 12, 9);

  it("expires 30 days after the day", () => {
    expect(tools.daysLeft("2026-12-09", now)).toBe(30);
    expect(tools.daysLeft("2026-12-08", now)).toBe(29);
    expect(tools.daysLeft("2026-11-10", now)).toBe(1);
  });

  it("never goes negative", () => {
    expect(tools.daysLeft("2026-01-01", now)).toBe(0);
  });

  it("words the hint", () => {
    expect(tools.expiryText("2026-12-09", now)).toBe("Expires in 30 days");
    expect(tools.expiryText("2026-11-10", now)).toBe("Expires in 1 day");
    expect(tools.expiryText("2026-10-01", now)).toBe("Expires today");
  });
});

describe("reordering", () => {
  it("builds the order the server expects", () => {
    expect(reorderOrder(4, 0, 2)).toEqual([1, 2, 0, 3]);
    expect(reorderOrder(4, 3, 0)).toEqual([3, 0, 1, 2]);
    expect(reorderOrder(3, 1, 1)).toEqual([0, 1, 2]);
  });

  it("applies it to a list", () => {
    expect(applyOrder(["a", "b", "c", "d"], reorderOrder(4, 0, 2))).toEqual(["b", "c", "a", "d"]);
  });
});

describe("helpers", () => {
  it("lets the creator or a host edit", () => {
    const playlist = { createdBy: { id: "a" } };
    expect(canEditPlaylist(playlist, "a", false)).toBe(true);
    expect(canEditPlaylist(playlist, "b", false)).toBe(false);
    expect(canEditPlaylist(playlist, "b", true)).toBe(true);
    expect(canEditPlaylist({ createdBy: null }, "b", false)).toBe(false);
  });

  it("keeps only track fields", () => {
    expect(toTrack({ ID: 1, Type: "youtube", Name: "n", queueId: "q", addedBy: "x", position: 2 })).toEqual({ ID: 1, Type: "youtube", Name: "n" });
  });

  it("splits into batches of 200", () => {
    expect(chunk(Array.from({ length: 450 }, (_, i) => i)).map(c => c.length)).toEqual([200, 200, 50]);
  });

  it("fills a collage", () => {
    expect(collageTiles([])).toEqual([]);
    expect(collageTiles(["a"])).toEqual(["a"]);
    expect(collageTiles(["a", "b", "c"])).toEqual(["a", "b", "c", "a"]);
  });
});

describe("export text", () => {
  it("lists artist and title, dropping unknown artists", () => {
    expect(songListText([{ Artist: "Daft Punk", Name: "Around the World" }, { Artist: "Unknown", Name: "Mystery" }, { Name: "Bare" }])).toBe("Daft Punk - Around the World\nMystery\nBare");
  });

  it("labels parts by the songs they cover", () => {
    const parts = [{ from: 0, count: 50 }, { from: 50, count: 20 }];
    expect(partLabel(parts[1], parts)).toBe("Open songs 51 to 70");
    expect(partLabel(parts[0], [parts[0]])).toBe("Open in YouTube");
  });
});
