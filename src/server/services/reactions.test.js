import { describe, it, expect } from "vitest";
import { createReactions, EMOJIS } from "./reactions.js";

describe(`reactions`, () => {
  it(`accepts every emoji in the fixed set`, () => {
    const clock = { t: 1000 };
    EMOJIS.forEach((emoji, i) => {
      const reactions = createReactions({ now: () => clock.t });
      expect(reactions.react(`u${i}`, emoji)).toEqual({ ok: true, reaction: { emoji, userId: `u${i}`, at: 1000 } });
    });
    expect(EMOJIS).toHaveLength(8);
  });

  it(`accepts a heart without its variation selector and returns the canonical emoji`, () => {
    expect(createReactions().react(`u`, `❤`).reaction.emoji).toBe(`❤️`);
  });

  it(`rejects anything outside the set`, () => {
    const reactions = createReactions();
    [`💩`, ``, `🔥🔥`, 5, null, undefined, {}].forEach(emoji => expect(reactions.react(`u`, emoji).ok).toBe(false));
  });

  it(`has no rate limit`, () => {
    const reactions = createReactions({ now: () => 0 });
    for (let i = 0; i < 50; i++) expect(reactions.react(`a`, `🔥`).ok).toBe(true);
  });
});
