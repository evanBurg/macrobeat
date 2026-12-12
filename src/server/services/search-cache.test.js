import { describe, it, expect, vi } from "vitest";
import { createSearchCache, parseLimit } from "./search-cache.js";

describe(`parseLimit`, () => {
  it(`defaults, and caps what a client may ask for`, () => {
    expect(parseLimit(undefined)).toBe(30);
    expect(parseLimit(`abc`)).toBe(30);
    expect(parseLimit(`-4`)).toBe(30);
    expect(parseLimit(`12`)).toBe(12);
    expect(parseLimit(`9999`)).toBe(50);
  });
});

describe(`search cache`, () => {
  it(`serves a repeat search without asking the provider again`, async () => {
    const cache = createSearchCache();
    const fetchValue = vi.fn(async () => [1]);
    await cache.run(`a`, fetchValue);
    expect(await cache.run(`a`, fetchValue)).toEqual([1]);
    expect(fetchValue).toHaveBeenCalledTimes(1);
  });

  it(`shares one in-flight request between identical searches`, async () => {
    const cache = createSearchCache();
    const fetchValue = vi.fn(async () => [1]);
    await Promise.all([cache.run(`a`, fetchValue), cache.run(`a`, fetchValue)]);
    expect(fetchValue).toHaveBeenCalledTimes(1);
  });

  it(`asks again after the entry expires`, async () => {
    let time = 0;
    const cache = createSearchCache({ ttlMs: 100, now: () => time });
    const fetchValue = vi.fn(async () => [1]);
    await cache.run(`a`, fetchValue);
    time = 101;
    await cache.run(`a`, fetchValue);
    expect(fetchValue).toHaveBeenCalledTimes(2);
  });

  it(`does not keep failures`, async () => {
    const cache = createSearchCache();
    const fetchValue = vi.fn().mockRejectedValueOnce(new Error(`down`)).mockResolvedValue([2]);
    await expect(cache.run(`a`, fetchValue)).rejects.toThrow(`down`);
    expect(await cache.run(`a`, fetchValue)).toEqual([2]);
  });

  it(`drops the oldest entry past the cap`, async () => {
    const cache = createSearchCache({ max: 2 });
    const fetchValue = vi.fn(async () => [1]);
    await cache.run(`a`, fetchValue);
    await cache.run(`b`, fetchValue);
    await cache.run(`c`, fetchValue);
    await cache.run(`a`, fetchValue);
    expect(fetchValue).toHaveBeenCalledTimes(4);
  });
});
