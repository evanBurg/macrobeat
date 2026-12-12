import { describe, expect, it } from "vitest";
import { groupNights } from "./groupNights";

const at = (day, hour, minute = 0) => new Date(2026, 11, day, hour, minute).getTime();
const play = (id, startedAt) => ({ id, startedAt });

describe("groupNights", () => {
  it("keeps plays within three hours of each other together", () => {
    const groups = groupNights([play(3, at(5, 23, 30)), play(2, at(5, 22)), play(1, at(5, 20, 45))]);
    expect(groups).toHaveLength(1);
    expect(groups[0].items.map(item => item.id)).toEqual([3, 2, 1]);
  });

  it("starts a new group after a gap of more than three hours", () => {
    const groups = groupNights([play(3, at(5, 23)), play(2, at(5, 20, 30)), play(1, at(4, 22))]);
    expect(groups.map(group => group.items.length)).toEqual([2, 1]);
  });

  it("names a late night after the evening it started", () => {
    const [group] = groupNights([play(2, at(6, 1)), play(1, at(5, 22))]);
    const saturday = new Date(2026, 11, 5).toLocaleDateString([], { weekday: "long" });
    expect(group.title).toBe(`${saturday} night`);
  });

  it("returns nothing for no plays", () => {
    expect(groupNights([])).toEqual([]);
  });
});
