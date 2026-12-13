import { describe, it, expect } from "vitest";
import { GROUP_MS, canDelete, firstUnread, groupMessages, mergeMessages, removeMessage, whisperLabel } from "./chatTools";

const T = new Date(2026, 11, 9, 12, 0, 0).getTime();
const msg = (id, from, at, to = null) => ({ id, from, to, text: `m${id}`, drawing: null, createdAt: T + at });

describe("groupMessages", () => {
  it("groups one sender's messages within 3 minutes", () => {
    const groups = groupMessages([msg(1, "a", 0), msg(2, "a", GROUP_MS), msg(3, "a", GROUP_MS * 2)]);
    expect(groups.map(g => g.items.length)).toEqual([3]);
  });

  it("splits when the gap is over 3 minutes", () => {
    const groups = groupMessages([msg(1, "a", 0), msg(2, "a", GROUP_MS + 1)]);
    expect(groups).toHaveLength(2);
  });

  it("splits on a different sender", () => {
    expect(groupMessages([msg(1, "a", 0), msg(2, "b", 1000), msg(3, "a", 2000)])).toHaveLength(3);
  });

  it("keeps whispers apart from the room and from other whispers", () => {
    const groups = groupMessages([msg(1, "a", 0), msg(2, "a", 1000, "b"), msg(3, "a", 2000, "c"), msg(4, "a", 3000, "c")]);
    expect(groups.map(g => g.items.length)).toEqual([1, 1, 2]);
  });

  it("splits across midnight", () => {
    const late = new Date(2026, 11, 9, 23, 59).getTime();
    const early = new Date(2026, 11, 10, 0, 0).getTime();
    expect(groupMessages([{ ...msg(1, "a", 0), createdAt: late }, { ...msg(2, "a", 0), createdAt: early }])).toHaveLength(2);
  });

  it("handles an empty timeline", () => {
    expect(groupMessages([])).toEqual([]);
  });

  it("starts a new group at the first unread message", () => {
    const groups = groupMessages([msg(1, "a", 0), msg(2, "a", 1000), msg(3, "a", 2000)], 2);
    expect(groups.map(g => g.items.map(m => m.id))).toEqual([[1], [2, 3]]);
  });
});

describe("firstUnread", () => {
  const items = [msg(1, "a", 0), msg(2, "me", 1000), msg(3, "b", 2000), msg(4, "a", 3000)];

  it("finds the oldest message from someone else after the read mark", () => {
    expect(firstUnread(items, T + 500, "me")).toBe(3);
  });

  it("skips your own messages", () => {
    expect(firstUnread([msg(1, "me", 1000)], T, "me")).toBeNull();
  });

  it("is null when everything is read", () => {
    expect(firstUnread(items, T + 3000, "me")).toBeNull();
  });
});

describe("merging", () => {
  it("prepends older pages in order without duplicates", () => {
    const merged = mergeMessages([msg(3, "a", 3000), msg(4, "a", 4000)], [msg(1, "a", 1000), msg(2, "a", 2000), msg(3, "a", 3000)]);
    expect(merged.map(m => m.id)).toEqual([1, 2, 3, 4]);
  });

  it("returns the same list when nothing is new", () => {
    const items = [msg(1, "a", 0)];
    expect(mergeMessages(items, [msg(1, "a", 0)])).toBe(items);
  });

  it("removes a deleted message", () => {
    expect(removeMessage([msg(1, "a", 0), msg(2, "a", 1)], 1).map(m => m.id)).toEqual([2]);
  });
});

describe("rules", () => {
  it("lets authors delete their own and hosts delete room messages", () => {
    expect(canDelete(msg(1, "me", 0), "me", false)).toBe(true);
    expect(canDelete(msg(1, "you", 0), "me", false)).toBe(false);
    expect(canDelete(msg(1, "you", 0), "me", true)).toBe(true);
    expect(canDelete(msg(1, "you", 0, "me"), "me", true)).toBe(false);
    expect(canDelete(msg(1, "me", 0, "you"), "me", false)).toBe(true);
  });

  it("words whispers from either side", () => {
    const name = id => ({ b: "Maya" })[id];
    expect(whisperLabel(msg(1, "me", 0, "b"), "me", name)).toBe("whispered to Maya");
    expect(whisperLabel(msg(1, "b", 0, "me"), "me", name)).toBe("whispered to you");
  });
});
