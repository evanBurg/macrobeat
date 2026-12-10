import { describe, expect, it } from "vitest";
import { hostVoteLabel, percentLabel, voteLabel, votesFor } from "./partyTools";

describe("percentLabel", () => {
  it("calls 50 a majority", () => {
    expect(percentLabel(50)).toBe("50% (majority)");
    expect(percentLabel(10)).toBe("10%");
    expect(percentLabel(100)).toBe("100%");
  });
});

describe("voteLabel", () => {
  it("shows the live count", () => {
    expect(voteLabel({ votes: 2, needed: 3, voted: false })).toBe("Vote to skip · 2/3");
    expect(voteLabel({ votes: 0, needed: 2, voted: false })).toBe("Vote to skip · 0/2");
  });
  it("says so once you voted", () => {
    expect(voteLabel({ votes: 1, needed: 2, voted: true })).toBe("Voted to skip · 1/2");
  });
  it("leaves the count off until the server has one", () => {
    expect(voteLabel({ votes: 0, needed: 0, voted: false })).toBe("Vote to skip");
  });
});

describe("hostVoteLabel", () => {
  it("shows the count passively", () => {
    expect(hostVoteLabel({ votes: 2, needed: 3 })).toBe("Skip votes 2/3");
    expect(hostVoteLabel({ votes: 1, needed: 0 })).toBe("Skip votes 1");
  });
});

describe("votesFor", () => {
  const skipVotes = { queueId: "q1", votes: ["a", "b"], needed: 3 };
  it("only counts votes for the song playing now", () => {
    expect(votesFor(skipVotes, "q1")).toEqual({ votes: ["a", "b"], needed: 3 });
    expect(votesFor(skipVotes, "q2")).toEqual({ votes: [], needed: 0 });
    expect(votesFor(null, "q1")).toEqual({ votes: [], needed: 0 });
  });
});
