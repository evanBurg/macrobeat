import { describe, expect, it } from "vitest";
import { speakerGain } from "./gain";

describe("speakerGain", () => {
  it("is just the volume without a correction", () => {
    expect(speakerGain(50, 0)).toBeCloseTo(0.5);
    expect(speakerGain(80)).toBeCloseTo(0.8);
  });
  it("turns quiet songs up and loud ones down", () => {
    expect(speakerGain(50, 6)).toBeCloseTo(0.5 * 10 ** (6 / 20));
    expect(speakerGain(50, -6)).toBeCloseTo(0.5 * 10 ** (-6 / 20));
  });
  it("never goes past full scale", () => {
    expect(speakerGain(100, 6)).toBe(1);
    expect(speakerGain(90, 3)).toBe(1);
  });
  it("is silent at zero volume", () => {
    expect(speakerGain(0, 6)).toBe(0);
  });
  it("ignores junk", () => {
    expect(speakerGain(50, NaN)).toBeCloseTo(0.5);
    expect(speakerGain(50, undefined)).toBeCloseTo(0.5);
    expect(speakerGain(150, 0)).toBe(1);
    expect(speakerGain(50, -40)).toBeCloseTo(0.5 * 10 ** (-12 / 20));
  });
});
