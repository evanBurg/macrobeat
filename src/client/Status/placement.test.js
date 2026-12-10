import { describe, it, expect } from "vitest";
import { overlaps, pickNext, placeUnit, unitSize } from "./placement";

const seeded = seed => () => {
  seed = (seed * 16807) % 2147483647;
  return (seed - 1) / 2147483646;
};

describe("unitSize", () => {
  it("grows with the text up to a limit", () => {
    expect(unitSize({ text: "hi" }).w).toBeLessThan(unitSize({ text: "a longer status here" }).w);
    expect(unitSize({ text: "x".repeat(40) }).w).toBe(unitSize({ text: "y".repeat(39) }).w);
  });

  it("wraps long text onto more lines", () => {
    expect(unitSize({ text: "x".repeat(40) }).h).toBeGreaterThan(unitSize({ text: "hi" }).h);
  });

  it("makes room for a drawing", () => {
    expect(unitSize({ text: "", drawing: {} }).h).toBeGreaterThan(unitSize({ text: "hi" }).h);
  });
});

describe("placeUnit", () => {
  const area = { left: 0, top: 0, w: 360, h: 500 };
  const size = { w: 200, h: 50 };

  it("stays inside the area", () => {
    const rng = seeded(7);
    for (let i = 0; i < 50; i++) {
      const r = placeUnit({ size, area, rng });
      expect(r.left).toBeGreaterThanOrEqual(0);
      expect(r.left + r.w).toBeLessThanOrEqual(360);
      expect(r.top + r.h).toBeLessThanOrEqual(500);
    }
  });

  it("never overlaps obstacles or earlier units", () => {
    const rng = seeded(42);
    const obstacles = [{ left: 0, top: 0, w: 360, h: 150 }];
    const placed = [];
    for (let i = 0; i < 4; i++) {
      const rect = placeUnit({ size, area, obstacles: [...obstacles, ...placed], rng });
      if (!rect) break;
      [...obstacles, ...placed].forEach(o => expect(overlaps(rect, o)).toBe(false));
      placed.push(rect);
    }
    expect(placed.length).toBeGreaterThan(1);
  });

  it("gives up when there is no room", () => {
    expect(placeUnit({ size, area, obstacles: [{ left: 0, top: 0, w: 360, h: 500 }] })).toBeNull();
    expect(placeUnit({ size: { w: 400, h: 10 }, area })).toBeNull();
  });
});

describe("pickNext", () => {
  it("cycles through everyone before repeating", () => {
    const ids = ["a", "b", "c"];
    const shown = {};
    const order = [];
    for (let i = 0; i < 6; i++) {
      const id = pickNext(ids, shown);
      shown[id] = i;
      order.push(id);
    }
    expect(order).toEqual(["a", "b", "c", "a", "b", "c"]);
  });

  it("skips people already on screen", () => {
    expect(pickNext(["a", "b"], {}, new Set(["a"]))).toBe("b");
    expect(pickNext(["a"], {}, new Set(["a"]))).toBeNull();
  });
});
