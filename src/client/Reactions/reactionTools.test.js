import { describe, expect, it } from "vitest";
import { EMOJI, floatOf, withReaction } from "./reactionTools";

describe("withReaction", () => {
  it("keeps the newest up to the cap", () => {
    let list = [];
    for (let i = 0; i < 30; i++) list = withReaction(list, { id: i }, 25);
    expect(list).toHaveLength(25);
    expect(list[0].id).toBe(5);
    expect(list[24].id).toBe(29);
  });
});

describe("floatOf", () => {
  it("stays on screen and drifts either way", () => {
    const low = floatOf({ emoji: "🔥", userId: "u" }, 1, () => 0);
    const high = floatOf({ emoji: "🔥", userId: "u" }, 2, () => 0.999);
    expect(low.left).toBe(8);
    expect(high.left).toBeLessThanOrEqual(92);
    expect(low.drift).toBeLessThan(0);
    expect(high.drift).toBeGreaterThan(0);
    expect(low).toMatchObject({ id: 1, emoji: "🔥", userId: "u" });
  });
});

describe("EMOJI", () => {
  it("is the server's set of eight", () => {
    expect(EMOJI).toHaveLength(8);
  });
});
