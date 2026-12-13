import { describe, it, expect } from "vitest";
import { MAX_POINTS, MAX_STROKES, bytesOf, shapeOf, clampPoint, fromDrawing, hitsStroke, pointCount, simplify, smoothPoint, strokePath, toDrawing, withinLimits } from "./drawing";

const stroke = (p, c = 1, s = 2) => ({ c, s, p });

describe("shapeOf", () => {
  it("reads the size from the drawing, old or new", () => {
    expect(shapeOf({ w: 256, h: 128 }).ratio).toBe(0.5);
    expect(shapeOf({ w: 256, h: 192 }).ratio).toBe(0.75);
    expect(shapeOf({}).ratio).toBe(0.75);
  });
});

describe("drawing serialization", () => {
  it("is null when there are no strokes", () => {
    expect(toDrawing([])).toBeNull();
  });

  it("outputs the documented shape", () => {
    expect(toDrawing([stroke([10, 10, 12, 14])])).toEqual({ w: 256, h: 192, strokes: [{ c: 1, s: 2, p: [10, 10, 12, 14] }] });
  });

  it("copies so edits don't leak back", () => {
    const strokes = [stroke([1, 1])];
    const drawing = toDrawing(strokes);
    drawing.strokes[0].p.push(2, 2);
    expect(strokes[0].p).toEqual([1, 1]);
  });

  it("round trips through JSON", () => {
    const drawing = toDrawing([stroke([0, 0, 256, 128]), stroke([5, 5], 7, 4)]);
    expect(toDrawing(fromDrawing(JSON.parse(JSON.stringify(drawing))))).toEqual(drawing);
  });

  it("reads nothing from a missing drawing", () => {
    expect(fromDrawing(null)).toEqual([]);
  });
});

describe("limits", () => {
  it("counts points across strokes", () => {
    expect(pointCount([stroke([1, 1, 2, 2]), stroke([3, 3])])).toBe(3);
  });

  it("allows up to the point limit and no more", () => {
    const flat = n => Array.from({ length: n * 2 }, () => 1);
    expect(withinLimits([stroke(flat(MAX_POINTS))])).toBe(true);
    expect(withinLimits([stroke(flat(MAX_POINTS - 1)), stroke(flat(2))])).toBe(false);
  });

  it("allows up to the stroke limit", () => {
    expect(withinLimits(Array.from({ length: MAX_STROKES }, () => stroke([1, 1])))).toBe(true);
    expect(withinLimits(Array.from({ length: MAX_STROKES + 1 }, () => stroke([1, 1])))).toBe(false);
  });

  it("stays under the byte limit with the widest coordinates", () => {
    const p = Array.from({ length: 2000 }, (_, i) => (i % 2 ? 128 : 256));
    expect(bytesOf([stroke(p)])).toBeLessThan(24 * 1024);
  });
});

describe("pointer helpers", () => {
  it("rounds and clamps to the canvas", () => {
    expect(clampPoint(-5, 300)).toEqual([0, 192]);
    expect(clampPoint(10.6, 20.4)).toEqual([11, 20]);
    expect(clampPoint(999, 4)).toEqual([256, 4]);
  });

  it("eases toward the pointer", () => {
    expect(smoothPoint([0, 0], [10, 20])).toEqual([5, 10]);
  });

  it("drops points on a straight line but keeps the corners", () => {
    expect(simplify([0, 0, 5, 0, 10, 0])).toEqual([0, 0, 10, 0]);
    expect(simplify([0, 0, 10, 0, 10, 10])).toEqual([0, 0, 10, 0, 10, 10]);
  });

  it("leaves short strokes alone", () => {
    expect(simplify([3, 3])).toEqual([3, 3]);
    expect(simplify([3, 3, 4, 4])).toEqual([3, 3, 4, 4]);
  });
});

describe("paths and erasing", () => {
  it("draws a dot as a zero length line", () => {
    expect(strokePath(stroke([4, 5]))).toBe("M4 5L4 5");
    expect(strokePath(stroke([1, 2, 3, 4]))).toBe("M1 2L3 4");
  });

  it("erases strokes the eraser touches", () => {
    const line = stroke([0, 0, 100, 0]);
    expect(hitsStroke(line, 50, 3, 3)).toBe(true);
    expect(hitsStroke(line, 50, 30, 3)).toBe(false);
    expect(hitsStroke(stroke([20, 20]), 22, 20, 3)).toBe(true);
  });
});
