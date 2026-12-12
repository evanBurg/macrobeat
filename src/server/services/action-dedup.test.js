import { describe, it, expect } from "vitest";
import { createActionDedup } from "./action-dedup.js";

describe(`createActionDedup`, () => {
  it(`accepts an id once per person`, () => {
    const dedup = createActionDedup();
    expect(dedup.claim(`a`, `1`)).toBe(true);
    expect(dedup.claim(`a`, `1`)).toBe(false);
    expect(dedup.claim(`b`, `1`)).toBe(true);
  });

  it(`always accepts actions without an id`, () => {
    const dedup = createActionDedup();
    expect(dedup.claim(`a`, undefined)).toBe(true);
    expect(dedup.claim(`a`, undefined)).toBe(true);
  });

  it(`forgets ids after the time limit`, () => {
    let time = 0;
    const dedup = createActionDedup({ ttlMs: 1000, now: () => time });
    dedup.claim(`a`, `1`);
    time = 1500;
    expect(dedup.claim(`a`, `1`)).toBe(true);
  });

  it(`keeps only the most recent ids`, () => {
    const dedup = createActionDedup({ limit: 2 });
    ["1", "2", "3"].forEach(id => dedup.claim(`a`, id));
    expect(dedup.claim(`a`, `1`)).toBe(true);
    expect(dedup.claim(`a`, `3`)).toBe(false);
  });
});
