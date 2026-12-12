import { describe, it, expect } from "vitest";
import { shiftFor, progressOf, reached, atBottom, THRESHOLD } from "./pullMath";

describe("pullMath", () => {
  it("resists the pull and ignores the wrong direction", () => {
    expect(shiftFor(100)).toBeCloseTo(40);
    expect(shiftFor(0)).toBe(0);
    expect(shiftFor(-30)).toBe(0);
  });

  it("caps how far the content can travel", () => {
    expect(shiftFor(5000)).toBe(140);
  });

  it("reports progress from 0 to 1 against the threshold", () => {
    expect(progressOf(-5)).toBe(0);
    expect(progressOf(THRESHOLD / 2)).toBeCloseTo(0.5);
    expect(progressOf(THRESHOLD * 3)).toBe(1);
  });

  it("is reached only at or past the threshold", () => {
    expect(reached(THRESHOLD - 1)).toBe(false);
    expect(reached(THRESHOLD)).toBe(true);
  });

  it("detects the bottom with a pixel of slack", () => {
    expect(atBottom({ scrollTop: 399.5, clientHeight: 600, scrollHeight: 1000 })).toBe(true);
    expect(atBottom({ scrollTop: 300, clientHeight: 600, scrollHeight: 1000 })).toBe(false);
    expect(atBottom({ scrollTop: 0, clientHeight: 600, scrollHeight: 600 })).toBe(true);
  });
});
