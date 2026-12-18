import { describe, expect, it } from "vitest";
import { canPause, playPauseEvent } from "./playControl";

describe("canPause", () => {
  it("always lets hosts pause", () => {
    expect(canPause(true, {})).toBe(true);
    expect(canPause(true, { guestsCanPause: false })).toBe(true);
  });

  it("lets guests pause only when the setting is on", () => {
    expect(canPause(false, { guestsCanPause: true })).toBe(true);
    expect(canPause(false, { guestsCanPause: false })).toBe(false);
    expect(canPause(false, {})).toBe(false);
    expect(canPause(false, undefined)).toBe(false);
  });
});

describe("playPauseEvent", () => {
  it("sends an explicit event", () => {
    expect(playPauseEvent(true)).toBe("pause");
    expect(playPauseEvent(false)).toBe("play");
  });
});
