import { describe, expect, it } from "vitest";
import { speakerGain, needsWebAudioVolume } from "./gain";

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

describe("needsWebAudioVolume", () => {
  it("is true for iPhone and iPad Safari", () => {
    expect(needsWebAudioVolume({ userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)" })).toBe(true);
    expect(needsWebAudioVolume({ userAgent: "Mozilla/5.0 (Macintosh)", platform: "MacIntel", maxTouchPoints: 5 })).toBe(true);
  });

  it("is false for Android TV, Android phones and desktops", () => {
    expect(needsWebAudioVolume({ userAgent: "Mozilla/5.0 (Linux; Android 14) wv Chrome MacrobeatTV/1.0.0" })).toBe(false);
    expect(needsWebAudioVolume({ userAgent: "Mozilla/5.0 (Linux; Android 15; Pixel 9)" })).toBe(false);
    expect(needsWebAudioVolume({ userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64)", platform: "Win32" })).toBe(false);
    expect(needsWebAudioVolume({ userAgent: "Mozilla/5.0 (Macintosh)", platform: "MacIntel", maxTouchPoints: 0 })).toBe(false);
  });
});
