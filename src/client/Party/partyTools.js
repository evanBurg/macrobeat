export const DEFAULT_SETTINGS = {
  fairQueue: false,
  voteSkip: true,
  voteSkipPercent: 50,
  voteSkipMin: 2,
  playNextLimit: false,
  playNextLimitCount: 2,
  playNextLimitMinutes: 30,
  lyrics: false,
  autoplaySimilar: false,
  normalizeVolume: true,
  blockDuplicates: true,
  showJoinUrl: false,
  chatOnTv: true,
  guestsCanPause: false
};

export const percentLabel = percent => (percent === 50 ? "50% (majority)" : `${percent}%`);

const count = ({ votes, needed }) => (needed > 0 ? ` · ${votes}/${needed}` : "");

// The guest button: tap to vote, tap again to take the vote back
export const voteLabel = ({ votes, needed, voted }) => `${voted ? "Voted to skip" : "Vote to skip"}${count({ votes, needed })}`;

// What a host sees instead of a button
export const hostVoteLabel = ({ votes, needed }) => `Skip votes ${votes}${needed > 0 ? `/${needed}` : ""}`;

// Votes only count for the song that is playing now
export const votesFor = (skipVotes, queueId) =>
  skipVotes && queueId && skipVotes.queueId === queueId ? { votes: skipVotes.votes || [], needed: skipVotes.needed || 0 } : { votes: [], needed: 0 };
