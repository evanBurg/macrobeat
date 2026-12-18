/**
 * Votes needed to skip: `max(voteSkipMin, ceil(online * voteSkipPercent / 100))`.
 * At exactly 50% it is a strict majority (`floor(online / 2) + 1`), so a tie never skips.
 */
export const votesNeeded = (online, { voteSkipPercent, voteSkipMin }) => {
  const share = voteSkipPercent === 50 ? Math.floor(online / 2) + 1 : Math.ceil((online * voteSkipPercent) / 100);
  return Math.max(voteSkipMin, share);
};

/** Votes for skipping the current song; they reset whenever the current queueId changes. */
export const createVoteSkip = () => {
  let queueId = null;
  const votes = new Set();

  // Returns true when the song changed and the votes were cleared
  const follow = currentId => {
    const changed = (currentId ?? null) !== queueId;
    if (changed) {
      queueId = currentId ?? null;
      votes.clear();
    }
    return changed;
  };

  return {
    follow,
    toggle: userId => {
      if (!votes.delete(userId)) votes.add(userId);
      return votes.has(userId);
    },
    // People who went offline no longer count
    prune: onlineIds => [...votes].filter(id => !onlineIds.has(id)).forEach(id => votes.delete(id)),
    reset: () => votes.clear(),
    // A merged profile keeps its vote, once
    rename: (fromId, toId) => votes.delete(fromId) && votes.add(toId),
    state: (online, settings) => ({ queueId, votes: [...votes], needed: votesNeeded(online, settings) }),
    reached: (online, settings) => queueId !== null && votes.size >= votesNeeded(online, settings)
  };
};
