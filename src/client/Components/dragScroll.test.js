import { describe, expect, it } from "vitest";
import { blendVelocity, edges, passedSlop, releaseVelocity, stepMomentum } from "./dragScroll";

const middle = { atStart: false, atEnd: false };

describe("passedSlop", () => {
  it("treats small wobbles as a click", () => {
    expect(passedSlop(3, 3)).toBe(false);
    expect(passedSlop(-5, 0)).toBe(false);
  });

  it("treats longer moves as a drag", () => {
    expect(passedSlop(6, 0)).toBe(true);
    expect(passedSlop(4, 4)).toBe(true);
  });
});

describe("edges", () => {
  it("knows the start and end", () => {
    expect(edges(0, 1000, 400)).toEqual({ atStart: true, atEnd: false });
    expect(edges(600, 1000, 400)).toEqual({ atStart: false, atEnd: true });
    expect(edges(300, 1000, 400)).toEqual(middle);
  });

  it("is at both ends when nothing overflows", () => {
    expect(edges(0, 400, 400)).toEqual({ atStart: true, atEnd: true });
  });

  it("forgives subpixel rounding", () => {
    expect(edges(599.5, 1000, 400).atEnd).toBe(true);
  });
});

describe("momentum", () => {
  it("smooths velocity", () => {
    expect(blendVelocity(0, 10, 10)).toBeCloseTo(0.8);
    expect(blendVelocity(1, 0, 0)).toBe(1);
  });

  it("drops velocity after the mouse rests", () => {
    expect(releaseVelocity(2, 20)).toBe(2);
    expect(releaseVelocity(2, 200)).toBe(0);
  });

  it("slows down each frame and stops", () => {
    let v = 2;
    let travelled = 0;
    let frames = 0;
    while (v !== 0 && frames < 1000) {
      const step = stepMomentum(v, 16);
      expect(Math.abs(step.v)).toBeLessThan(Math.abs(v));
      travelled += step.dx;
      v = step.v;
      frames++;
    }
    expect(v).toBe(0);
    expect(frames).toBeLessThan(200);
    expect(travelled).toBeGreaterThan(0);
  });

  it("keeps the direction", () => {
    expect(stepMomentum(-1, 16).dx).toBeLessThan(0);
  });
});
