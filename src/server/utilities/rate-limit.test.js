import { describe, it, expect, vi, afterEach } from "vitest";
import { createRateLimiter } from "./rate-limit.js";

afterEach(() => vi.useRealTimers());

describe(`createRateLimiter`, () => {
  it(`allows max hits per window per key and recovers as time passes`, () => {
    vi.useFakeTimers();
    const limiter = createRateLimiter({ max: 2, windowMs: 1000 });
    expect([limiter.take(`a`), limiter.take(`a`), limiter.take(`a`)]).toEqual([true, true, false]);
    expect(limiter.take(`b`)).toBe(true);
    vi.advanceTimersByTime(999);
    expect(limiter.take(`a`)).toBe(false);
    vi.advanceTimersByTime(2);
    expect(limiter.take(`a`)).toBe(true);
  });

  it(`does not count a check that is not a hit`, () => {
    const limiter = createRateLimiter({ max: 1, windowMs: 1000 });
    expect(limiter.allows(`a`)).toBe(true);
    expect(limiter.allows(`a`)).toBe(true);
    limiter.hit(`a`);
    expect(limiter.allows(`a`)).toBe(false);
  });

  it(`takes a per-call limit so the rule can change at runtime`, () => {
    let time = 0;
    const limiter = createRateLimiter({ max: 1, windowMs: 1000, now: () => time });
    const rule = { max: 2, windowMs: 5000 };
    expect([limiter.take(`a`, rule), limiter.take(`a`, rule), limiter.take(`a`, rule)]).toEqual([true, true, false]);
    time = 5001;
    expect(limiter.take(`a`, rule)).toBe(true);
  });
});
