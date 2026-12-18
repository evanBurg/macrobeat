import { describe, it, expect } from "vitest";
import { votesNeeded, createVoteSkip } from "./vote-skip.js";

const defaults = { voteSkipPercent: 50, voteSkipMin: 2 };

describe(`votesNeeded`, () => {
  it(`needs a strict majority at the default 50%, never fewer than 2`, () => {
    expect([1, 2, 3, 4, 5, 6, 7, 10].map(n => votesNeeded(n, defaults))).toEqual([2, 2, 2, 3, 3, 4, 4, 6]);
  });

  it(`rounds other percentages up`, () => {
    const at = voteSkipPercent => n => votesNeeded(n, { voteSkipPercent, voteSkipMin: 1 });
    expect([1, 3, 4, 10].map(at(100))).toEqual([1, 3, 4, 10]);
    expect([1, 3, 4, 10].map(at(25))).toEqual([1, 1, 1, 3]);
    expect([3, 5, 10].map(at(70))).toEqual([3, 4, 7]);
  });

  it(`lets a lone person skip only when the minimum is 1`, () => {
    expect(votesNeeded(1, { voteSkipPercent: 50, voteSkipMin: 1 })).toBe(1);
    expect(votesNeeded(1, defaults)).toBe(2);
  });

  it(`honors a higher minimum`, () => {
    expect(votesNeeded(3, { voteSkipPercent: 10, voteSkipMin: 3 })).toBe(3);
  });
});

describe(`createVoteSkip`, () => {
  it(`toggles a vote and counts toward the threshold with three people online`, () => {
    const votes = createVoteSkip();
    votes.follow(`q1`);
    expect(votes.toggle(`a`)).toBe(true);
    expect(votes.reached(3, defaults)).toBe(false);
    expect(votes.state(3, defaults)).toEqual({ queueId: `q1`, votes: [`a`], needed: 2 });
    votes.toggle(`b`);
    expect(votes.reached(3, defaults)).toBe(true);
    expect(votes.toggle(`b`)).toBe(false);
    expect(votes.reached(3, defaults)).toBe(false);
  });

  it(`resets when the song changes and keeps votes while it stays`, () => {
    const votes = createVoteSkip();
    votes.follow(`q1`);
    votes.toggle(`a`);
    expect(votes.follow(`q1`)).toBe(false);
    expect(votes.state(3, defaults).votes).toEqual([`a`]);
    expect(votes.follow(`q2`)).toBe(true);
    expect(votes.state(3, defaults)).toEqual({ queueId: `q2`, votes: [], needed: 2 });
  });

  it(`drops votes from people who went offline`, () => {
    const votes = createVoteSkip();
    votes.follow(`q1`);
    votes.toggle(`a`);
    votes.toggle(`b`);
    votes.prune(new Set([`a`]));
    expect(votes.state(2, defaults).votes).toEqual([`a`]);
  });

  it(`never reaches without a current song`, () => {
    const votes = createVoteSkip();
    votes.follow(null);
    votes.toggle(`a`);
    expect(votes.reached(1, { voteSkipPercent: 10, voteSkipMin: 1 })).toBe(false);
  });
});

describe(`rename`, () => {
  it(`moves a vote to the merged profile without double counting`, () => {
    const votes = createVoteSkip();
    votes.follow(`q1`);
    votes.toggle(`old`);
    votes.toggle(`new`);
    votes.rename(`old`, `new`);
    expect(votes.state(3, defaults).votes).toEqual([`new`]);
  });
});
