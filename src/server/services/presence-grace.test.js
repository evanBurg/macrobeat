import { describe, it, expect, vi, afterEach } from "vitest";
import { createPresenceGrace } from "./presence-grace.js";

afterEach(() => vi.useRealTimers());

describe(`createPresenceGrace`, () => {
  const setup = () => {
    vi.useFakeTimers();
    const expired = [];
    const grace = createPresenceGrace({ graceMs: 1000, onExpire: id => expired.push(id) });
    return { grace, expired };
  };

  it(`expires someone only after the grace period`, () => {
    const { grace, expired } = setup();
    grace.schedule(`a`);
    vi.advanceTimersByTime(999);
    expect(expired).toEqual([]);
    expect(grace.pending(`a`)).toBe(true);
    vi.advanceTimersByTime(1);
    expect(expired).toEqual([`a`]);
    expect(grace.pending(`a`)).toBe(false);
  });

  it(`cancelling stops the removal`, () => {
    const { grace, expired } = setup();
    grace.schedule(`a`);
    expect(grace.cancel(`a`)).toBe(true);
    expect(grace.cancel(`a`)).toBe(false);
    vi.advanceTimersByTime(5000);
    expect(expired).toEqual([]);
  });

  it(`scheduling again restarts the clock and keeps people separate`, () => {
    const { grace, expired } = setup();
    grace.schedule(`a`);
    grace.schedule(`b`);
    vi.advanceTimersByTime(600);
    grace.schedule(`a`);
    vi.advanceTimersByTime(600);
    expect(expired).toEqual([`b`]);
    vi.advanceTimersByTime(400);
    expect(expired).toEqual([`b`, `a`]);
  });
});
