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
  const now = new Date(2026, 11, 9, 22, 0).getTime();
  const ago = seconds => now / 1000 - seconds;
  it("counts minutes for recent visits", () => {
    expect(lastSeenText(ago(10), now)).toBe("Last seen just now");
    expect(lastSeenText(ago(5 * 60), now)).toBe("Last seen 5 min ago");
  });

  it("switches to local clock times after an hour", () => {
    expect(lastSeenText(ago(3600), now)).toMatch(/^Last seen Today 9:00\sPM$/);
    expect(lastSeenText(new Date(2026, 11, 8, 23, 5).getTime() / 1000, now)).toMatch(/^Last seen Yesterday 11:05\sPM$/);
  });

  it("handles a missing timestamp", () => {
    expect(lastSeenText(null, now)).toBe("Not seen yet");
  });
});
