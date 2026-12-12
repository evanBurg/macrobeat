import { describe, it, expect } from "vitest";
import { hasRealAlbum, missingTracks, titleKey } from "./albumMore";

const song = Name => ({ Name });

describe("titleKey", () => {
  it("ignores case, accents, brackets and remaster tails", () => {
    expect(titleKey("Café (Live)")).toBe("cafe");
    expect(titleKey("Midnight City - 2020 Remaster")).toBe("midnight city");
    expect(titleKey("  MIDNIGHT   CITY ")).toBe("midnight city");
  });
});

describe("missingTracks", () => {
  it("keeps only the songs the library lacks, in order, once each", () => {
    const tracks = [song("Intro"), song("Midnight City"), song("Reunion"), song("Reunion (Radio Edit)")];
    expect(missingTracks(tracks, [song("midnight city")]).map(t => t.Name)).toEqual(["Intro", "Reunion"]);
  });

  it("is empty when the library has everything", () => {
    expect(missingTracks([song("A")], [song("A")])).toEqual([]);
  });
});

describe("hasRealAlbum", () => {
  it("needs a named album and artist", () => {
    expect(hasRealAlbum({ Name: "Album", Artist: "Band" })).toBe(true);
    expect(hasRealAlbum({ Name: "Unknown", Artist: "Band" })).toBe(false);
    expect(hasRealAlbum({ Name: "Album", Artist: "Unknown" })).toBe(false);
  });
});
