import { describe, it, expect } from "vitest";
import { artistLine, detailLine } from "./songText";

describe("artistLine", () => {
  it("shows the artist when known", () => {
    expect(artistLine({ Artist: "Daft Punk", Type: "youtube" })).toBe("Daft Punk");
  });

  it("shows the source instead of Unknown", () => {
    expect(artistLine({ Artist: "Unknown", Type: "youtube" })).toBe("YouTube");
    expect(artistLine({ Artist: "", Type: "soundcloud" })).toBe("SoundCloud");
  });

  it("shows nothing when there is no source either", () => {
    expect(artistLine({ Artist: "Unknown" })).toBe("");
  });
});

describe("detailLine", () => {
  it("joins artist and album", () => {
    expect(detailLine({ Artist: "A", Album: "B" })).toBe("A • B");
  });

  it("drops a missing album", () => {
    expect(detailLine({ Artist: "A", Album: "Unknown" })).toBe("A");
  });

  it("falls back to the source", () => {
    expect(detailLine({ Artist: "Unknown", Album: "Unknown", Type: "youtube" })).toBe("YouTube");
  });
});
