import { describe, expect, it } from "vitest";
import { isQueueEnded, tonightRecap } from "./endOfQueue";

const HOUR = 3600 * 1000;
const play = (id, hoursAgo, name) => ({ id, startedAt: 100 * HOUR - hoursAgo * HOUR, addedBy: name ? { name } : null });

describe("isQueueEnded", () => {
  it("needs an ended status on the last song", () => {
    expect(isQueueEnded("ended", [{}, {}], 1)).toBe(true);
    expect(isQueueEnded("ended", [{}, {}], 0)).toBe(false);
    expect(isQueueEnded("playing", [{}], 0)).toBe(false);
    expect(isQueueEnded("ended", [], -1)).toBe(false);
  });
});

describe("tonightRecap", () => {
  it("counts the current night and names the top adder", () => {
    const items = [play(1, 0.1, "kev"), play(2, 0.5, "kev"), play(3, 1, "mia"), play(4, 20)];
    expect(tonightRecap(items, 100 * HOUR)).toBe("3 songs tonight · most added by kev");
  });

  it("drops the adder when nobody is known and hides stale nights", () => {
    expect(tonightRecap([play(1, 0.1)], 100 * HOUR)).toBe("1 song tonight");
    expect(tonightRecap([play(1, 5, "kev")], 100 * HOUR)).toBe("");
    expect(tonightRecap([], 100 * HOUR)).toBe("");
  });
});
