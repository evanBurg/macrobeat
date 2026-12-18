import { describe, expect, it } from "vitest";
import { ARTWORK_SIZES, artworkFor, imageType, metadataFor, metadataKey, positionChanged, positionFor, seekTarget } from "./mediaSession";

const BASE = "http://192.168.1.5:5000/";

describe("artworkFor", () => {
  it("lists every size with an absolute URL", () => {
    const art = artworkFor("/api/plex/art?key=1", BASE);
    expect(art.map(a => a.sizes)).toEqual(ARTWORK_SIZES.map(s => `${s}x${s}`));
    expect(art[0]).toEqual({ src: "http://192.168.1.5:5000/api/plex/art?key=1", sizes: "96x96" });
  });

  it("guesses a type from the extension", () => {
    expect(artworkFor("https://i.ytimg.com/vi/x/hqdefault.jpg", BASE)[0].type).toBe("image/jpeg");
    expect(imageType("https://a.b/c.PNG?x=1")).toBe("image/png");
    expect(imageType("https://a.b/c.webp")).toBe("image/webp");
    expect(imageType("https://a.b/art")).toBe(null);
  });

  it("skips missing art", () => {
    expect(artworkFor("", BASE)).toEqual([]);
  });
});

describe("metadataKey", () => {
  it("changes only when what the OS shows changes", () => {
    const song = { Name: "A", Artist: "B", Album: "C", Image: "/a.jpg", queueId: 1 };
    const key = metadataKey(metadataFor(song, BASE));
    expect(metadataKey(metadataFor({ ...song, queueId: 2 }, BASE))).toBe(key);
    expect(metadataKey(metadataFor({ ...song, Name: "Z" }, BASE))).not.toBe(key);
    expect(metadataKey(metadataFor({ ...song, Image: "/b.jpg" }, BASE))).not.toBe(key);
    expect(metadataKey(metadataFor(null, BASE))).toBe("");
  });
});

describe("positionFor", () => {
  it("adds the time since the snapshot while playing", () => {
    expect(positionFor({ positionMs: 10000, receivedAt: 1000, ticking: true, duration: 200, now: 3000 })).toBe(12);
  });

  it("holds still while paused and stays inside the song", () => {
    expect(positionFor({ positionMs: 10000, receivedAt: 1000, ticking: false, duration: 200, now: 9000 })).toBe(10);
    expect(positionFor({ positionMs: 199000, receivedAt: 0, ticking: true, duration: 200, now: 5000 })).toBe(200);
  });
});

describe("positionChanged", () => {
  const prev = { duration: 200, playing: true, position: 10, at: 0 };

  it("is quiet while the OS's guess still holds", () => {
    expect(positionChanged(prev, { duration: 200, playing: true, position: 15.4, at: 5000 }, 5000)).toBe(false);
  });

  it("updates after a seek, a pause or a new song", () => {
    expect(positionChanged(prev, { duration: 200, playing: true, position: 60, at: 5000 }, 5000)).toBe(true);
    expect(positionChanged(prev, { duration: 200, playing: false, position: 15, at: 5000 }, 5000)).toBe(true);
    expect(positionChanged(prev, { duration: 180, playing: true, position: 15, at: 5000 }, 5000)).toBe(true);
    expect(positionChanged(null, prev, 0)).toBe(true);
  });
});

describe("seekTarget", () => {
  it("handles every seek action and clamps", () => {
    expect(seekTarget("seekto", { seekTime: 42 }, 10, 200)).toBe(42);
    expect(seekTarget("seekforward", {}, 10, 200)).toBe(20);
    expect(seekTarget("seekbackward", { seekOffset: 5 }, 10, 200)).toBe(5);
    expect(seekTarget("seekbackward", {}, 3, 200)).toBe(0);
    expect(seekTarget("seekto", { seekTime: 500 }, 3, 200)).toBe(200);
  });
});
