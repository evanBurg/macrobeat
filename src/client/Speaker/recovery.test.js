import { describe, expect, it } from "vitest";
import { MAX_RETRIES, isStuck, onUnexpectedPause, retryDelay } from "./recovery";

describe("onUnexpectedPause", () => {
  const base = { wanted: true, ended: false, blocked: false, retries: 0 };

  it("leaves pauses the server asked for alone", () => {
    expect(onUnexpectedPause({ ...base, wanted: false })).toEqual({ action: "none" });
  });

  it("ignores the pause at the end of a song", () => {
    expect(onUnexpectedPause({ ...base, ended: true })).toEqual({ action: "none" });
  });

  it("waits for a tap when the browser blocks audio", () => {
    expect(onUnexpectedPause({ ...base, blocked: true })).toEqual({ action: "none" });
  });

  it("retries with a growing delay", () => {
    expect(onUnexpectedPause(base)).toEqual({ action: "retry", delay: 500 });
    expect(onUnexpectedPause({ ...base, retries: 1 })).toEqual({ action: "retry", delay: 1000 });
    expect(retryDelay(2)).toBe(2000);
  });

  it("gives up and reports a stall after a few tries", () => {
    expect(onUnexpectedPause({ ...base, retries: MAX_RETRIES })).toEqual({ action: "stalled" });
  });
});

describe("isStuck", () => {
  const base = { wanted: true, paused: false, ended: false, startAt: 10, nowAt: 10.2 };

  it("is stuck when playback barely moved", () => {
    expect(isStuck(base)).toBe(true);
  });

  it("is fine when it kept playing from the buffer", () => {
    expect(isStuck({ ...base, nowAt: 15 })).toBe(false);
  });

  it("is stuck when paused while the server wants music", () => {
    expect(isStuck({ ...base, paused: true, nowAt: 15 })).toBe(true);
  });

  it("is never stuck when the server wants it paused or the song ended", () => {
    expect(isStuck({ ...base, wanted: false })).toBe(false);
    expect(isStuck({ ...base, ended: true })).toBe(false);
  });
});
