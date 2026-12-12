import { describe, it, expect } from "vitest";
import { wrap, nearestSlot, flingTarget, glide, velocityOf, bubbleLook, TIME_CONSTANT } from "./ringPhysics";

describe("ringPhysics", () => {
  it("wraps any slot onto a face, in both directions", () => {
    expect([wrap(0, 5), wrap(7, 5), wrap(-1, 5), wrap(-11, 5)]).toEqual([0, 2, 4, 4]);
  });

  it("finds the closest slot for a face, going the short way round", () => {
    expect(nearestSlot(0, 1, 40)).toBe(1);
    expect(nearestSlot(0, 39, 40)).toBe(-1);
    expect(nearestSlot(81.2, 0, 40)).toBe(80);
    expect(nearestSlot(-3, 38, 40)).toBe(-2);
  });

  it("carries a fling further the faster it goes and lands on a whole bubble", () => {
    expect(flingTarget(10.4, 0)).toBe(10);
    expect(flingTarget(10, 0.02)).toBe(Math.round(10 + 0.02 * TIME_CONSTANT));
    expect(flingTarget(10, -0.02)).toBe(Math.round(10 - 0.02 * TIME_CONSTANT));
  });

  it("glides from start to target and settles", () => {
    expect(glide(0, 8, 0)).toBe(0);
    expect(glide(0, 8, TIME_CONSTANT)).toBeCloseTo(8 - 8 / Math.E);
    expect(glide(0, 8, TIME_CONSTANT * 12)).toBeCloseTo(8, 3);
  });

  it("measures velocity over the last moments only", () => {
    expect(velocityOf([{ t: 0, x: 0 }])).toBe(0);
    expect(velocityOf([{ t: 0, x: 0 }, { t: 500, x: 0 }, { t: 550, x: 50 }, { t: 600, x: 100 }])).toBe(1);
  });

  it("makes the middle bubble biggest and fades the far ones", () => {
    expect(bubbleLook(0)).toEqual({ scale: 1.55, opacity: 1 });
    expect(bubbleLook(-1).scale).toBe(1);
    expect(bubbleLook(4).opacity).toBeLessThan(bubbleLook(1).opacity);
  });
});
