import { describe, expect, it } from "vitest";
import { axisOf } from "./axisLock";

describe("axisOf", () => {
  it("waits until the finger has moved past the slop", () => {
    expect(axisOf(3, 4)).toBeNull();
    expect(axisOf(0, 0)).toBeNull();
  });

  it("calls sideways moves x and up or down moves y", () => {
    expect(axisOf(12, 3)).toBe("x");
    expect(axisOf(-12, 3)).toBe("x");
    expect(axisOf(4, -15)).toBe("y");
    expect(axisOf(8, 8)).toBe("y");
  });
});
