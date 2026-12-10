import { describe, it, expect } from "vitest";
import { sortPeople, lastSeenText } from "./peopleList";

describe("sortPeople", () => {
  it("puts online people first, then the most recently seen", () => {
    const sorted = sortPeople([
      { id: "a", name: "Zed", online: false, lastSeen: 100 },
      { id: "b", name: "Bea", online: true },
      { id: "c", name: "Amy", online: false, lastSeen: 200 },
      { id: "d", name: "Al", online: true }
    ]);
    expect(sorted.map(p => p.id)).toEqual(["d", "b", "c", "a"]);
  });

  it("leaves out people who never picked a name", () => {
    expect(sortPeople([{ id: "x", name: null, online: false }])).toEqual([]);
  });
});

describe("lastSeenText", () => {
  const now = 1_000_000 * 1000;
  it("describes recent and old visits", () => {
    expect(lastSeenText(1_000_000 - 10, now)).toBe("Last seen just now");
    expect(lastSeenText(1_000_000 - 5 * 60, now)).toBe("Last seen 5 min ago");
    expect(lastSeenText(1_000_000 - 3 * 3600, now)).toBe("Last seen 3 h ago");
    expect(lastSeenText(1_000_000 - 86400, now)).toBe("Last seen 1 day ago");
  });

  it("handles a missing timestamp", () => {
    expect(lastSeenText(null, now)).toBe("Not seen yet");
  });
});
