import { describe, expect, it } from "vitest";
import { PLATFORMS, addRecent, clearRecents, loadPlatform, loadRecents, pickPlatform, platformsFor, savePlatform } from "./searchPrefs";

const memory = () => {
  const data = {};
  return { getItem: key => data[key] ?? null, setItem: (key, value) => (data[key] = String(value)) };
};

describe("platform", () => {
  it("remembers the last platform", () => {
    const storage = memory();
    expect(loadPlatform(storage)).toBeNull();
    savePlatform(storage, "youtube");
    expect(loadPlatform(storage)).toBe("youtube");
  });

  it("falls back to the first platform on offer when the remembered one is gone", () => {
    const available = PLATFORMS.filter(p => p.value !== "deezer");
    expect(pickPlatform("deezer", available)).toBe("ytmusic");
    expect(pickPlatform(null, available)).toBe("ytmusic");
    expect(pickPlatform("soundcloud", available)).toBe("soundcloud");
  });

  it("only offers Plex when the server has it, and keeps YT Music first", () => {
    expect(platformsFor({ plex: false }).map(p => p.value)).not.toContain("plex");
    expect(platformsFor({ plex: true }).map(p => p.value).at(-1)).toBe("plex");
    expect(platformsFor({ plex: true })[0].value).toBe("ytmusic");
  });

  it("drops a remembered Plex choice when Plex is gone", () => {
    expect(pickPlatform("plex", platformsFor({ plex: false }))).toBe("ytmusic");
    expect(pickPlatform("plex", platformsFor({ plex: true }))).toBe("plex");
  });

  it("survives storage that throws", () => {
    const broken = { getItem: () => { throw new Error("no"); }, setItem: () => { throw new Error("no"); } };
    expect(loadPlatform(broken)).toBeNull();
    expect(() => savePlatform(broken, "youtube")).not.toThrow();
    expect(loadRecents(broken)).toEqual([]);
  });
});

describe("recent searches", () => {
  it("keeps the newest first without repeats", () => {
    const storage = memory();
    addRecent(storage, "daft punk");
    addRecent(storage, "m83");
    expect(addRecent(storage, "Daft Punk")).toEqual(["Daft Punk", "m83"]);
  });

  it("caps the list and ignores one-letter queries", () => {
    const storage = memory();
    for (let i = 0; i < 12; i++) addRecent(storage, `song ${i}`);
    addRecent(storage, "a");
    expect(loadRecents(storage)).toHaveLength(8);
    expect(loadRecents(storage)[0]).toBe("song 11");
  });

  it("clears, and shrugs off junk in storage", () => {
    const storage = memory();
    addRecent(storage, "m83");
    clearRecents(storage);
    expect(loadRecents(storage)).toEqual([]);
    storage.setItem("macrobeat.recentSearches", "{nope");
    expect(loadRecents(storage)).toEqual([]);
  });
});
