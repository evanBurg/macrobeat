import { describe, expect, it } from "vitest";
import { hereLayout, hereRows } from "./hereLayout";

const box = { width: 560, height: 130, max: 130, min: 56 };

describe("hereLayout", () => {
  it("makes one person as big as the box allows", () => {
    const l = hereLayout({ ...box, count: 1 });
    expect(l.size).toBe(130);
    expect(l).toMatchObject({ shown: 1, more: 0, rows: 1 });
  });

  it("shrinks as more people arrive", () => {
    const sizes = [1, 4, 10, 20].map(count => hereLayout({ ...box, count }).size);
    for (let i = 1; i < sizes.length; i++) expect(sizes[i]).toBeLessThanOrEqual(sizes[i - 1]);
    expect(sizes[0]).toBeGreaterThan(sizes[3]);
  });

  it("never overflows the box", () => {
    for (const count of [1, 3, 8, 15, 30, 80]) {
      const l = hereLayout({ ...box, count });
      expect(l.rows * l.size + (l.rows - 1) * l.size * 0.08).toBeLessThanOrEqual(box.height + 0.001);
      expect(l.perRow * l.size * l.ratio + l.size * (1 - l.ratio)).toBeLessThanOrEqual(box.width + 0.001);
    }
  });

  it("keeps a floor and counts the rest", () => {
    const l = hereLayout({ ...box, count: 200 });
    expect(l.size).toBe(56);
    expect(l.more).toBeGreaterThan(0);
    expect(l.shown + l.more).toBe(200);
  });

  it("handles an unmeasured box", () => {
    expect(hereLayout({ ...box, count: 3, width: 0 }).shown).toBe(0);
    expect(hereLayout({ ...box, count: 0 }).shown).toBe(0);
  });
});

describe("hereRows", () => {
  it("chunks evenly", () => {
    expect(hereRows([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
  });
});
