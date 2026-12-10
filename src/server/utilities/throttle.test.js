import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { throttle } from "./util.js";

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe(`throttle`, () => {
  it(`runs at once, then collapses calls into one trailing run per window`, () => {
    const fn = vi.fn();
    const limited = throttle(fn, 2000);
    limited();
    limited();
    limited();
    expect(fn).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(1999);
    expect(fn).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(1);
    expect(fn).toHaveBeenCalledTimes(2);
    vi.advanceTimersByTime(5000);
    expect(fn).toHaveBeenCalledTimes(2);
    limited();
    expect(fn).toHaveBeenCalledTimes(3);
  });
});
