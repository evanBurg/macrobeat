import React, { useContext } from "react";
import { IoPlaySkipForward } from "react-icons/io5";
import { motion } from "motion/react";
import { AppContext } from "../AppContext";
import { hostVoteLabel, votesFor, voteLabel } from "./partyTools";

// Guests vote to skip; hosts have the real skip button, so they only see the count
const SkipVote = () => {
  const { settings, Queue, skipVotes, userID, isHost, socket } = useContext(AppContext);
  const song = Queue && Queue.CurrentSong;
  if (!settings.voteSkip || !song) return null;
  const { votes, needed } = votesFor(skipVotes, song.queueId);

  if (isHost) {
    return votes.length > 0 ? <span className="np-pill np-pill-static" role="status">{hostVoteLabel({ votes: votes.length, needed })}</span> : null;
  }

  const voted = votes.includes(userID);
  return (
    <motion.button
      type="button"
      className={`np-pill ${voted ? "np-pill-on" : ""}`}
      aria-pressed={voted}
      whileTap={{ scale: 0.96 }}
      onClick={() => socket.emit("skip:vote", { queueId: song.queueId })}
    >
      <IoPlaySkipForward />
      <span>{voteLabel({ votes: votes.length, needed, voted })}</span>
    </motion.button>
  );
};

export default SkipVote;
