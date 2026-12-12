import { describe, expect, it } from "vitest";
import { createResultCache } from "./resultCache";

describe("result cache", () => {
  it("keeps platforms apart and ignores case and padding in the query", () => {
    const cache = createResultCache();
    cache.set("deezer", "M83 ", [1]);
    expect(cache.get("deezer", "m83")).toEqual([1]);
    expect(cache.get("youtube", "m83")).toBeNull();
  });

  it("expires old entries", () => {
    let time = 0;
    const cache = createResultCache(() => time);
    cache.set("deezer", "m83", [1]);
    time = 11 * 60 * 1000;
    expect(cache.get("deezer", "m83")).toBeNull();
  });

  it("holds an empty result, which is still an answer", () => {
    const cache = createResultCache();
    cache.set("deezer", "zzzz", []);
    expect(cache.get("deezer", "zzzz")).toEqual([]);
  });

  it("drops the oldest entry past the cap", () => {
    const cache = createResultCache();
    for (let i = 0; i < 41; i++) cache.set("deezer", `q${i}`, [i]);
    expect(cache.get("deezer", "q0")).toBeNull();
    expect(cache.get("deezer", "q40")).toEqual([40]);
  });
});
