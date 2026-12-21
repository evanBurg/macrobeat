import { describe, it, expect } from "vitest";
import { sortPeople, lastSeenText, groupPeople, mergeTargets } from "./peopleList";
import { formatTime } from "../Components/time";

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
    // Times follow the machine's locale ("9:00 PM" or "9:00 p.m."), so compare with the same formatter
    expect(lastSeenText(ago(3600), now)).toBe(`Last seen Today ${formatTime(now - 3600 * 1000)}`);
    const lateYesterday = new Date(2026, 11, 8, 23, 5).getTime();
    expect(lastSeenText(lateYesterday / 1000, now)).toBe(`Last seen Yesterday ${formatTime(lateYesterday)}`);
  });

  it("handles a missing timestamp", () => {
    expect(lastSeenText(null, now)).toBe("Not seen yet");
  });
});

describe("mergeTargets", () => {
  const kev = { id: "k1", name: "Kev", online: true };
  it("puts the same name first and leaves out themselves, banned people and the nameless", () => {
    const people = [
      kev,
      { id: "a", name: "Amy", online: true },
      { id: "k2", name: "kev ", online: false, lastSeen: 5 },
      { id: "b", name: "Kev", online: false, banned: true },
      { id: "n", name: null, online: false }
    ];
    expect(mergeTargets(people, kev).map(p => p.id)).toEqual(["k2", "a"]);
  });

  it("is empty when nobody else is there", () => {
    expect(mergeTargets([kev], kev)).toEqual([]);
  });
});

describe("groupPeople", () => {
  it("orders hosts, here now, away, then banned", () => {
    const groups = groupPeople([
      { id: "ban", name: "Ban", online: false, banned: true, role: "host" },
      { id: "away", name: "Away", online: false, lastSeen: 5, role: "user" },
      { id: "here", name: "Here", online: true, role: "user" },
      { id: "h2", name: "Zoe", online: false, lastSeen: 9, role: "host" },
      { id: "h1", name: "Amy", online: true, role: "host" }
    ]);
    expect(groups.map(g => [g.key, g.people.map(p => p.id)])).toEqual([
      ["hosts", ["h1", "h2"]],
      ["here", ["here"]],
      ["away", ["away"]],
      ["banned", ["ban"]]
    ]);
  });

  it("drops empty groups", () => {
    expect(groupPeople([{ id: "a", name: "A", online: true, role: "user" }]).map(g => g.key)).toEqual(["here"]);
  });
});
