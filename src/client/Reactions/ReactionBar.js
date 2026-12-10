import React from "react";
import { motion } from "motion/react";
import { EMOJI } from "./reactionTools";
import "./reactions.css";

const ReactionBar = ({ socket }) => (
  <div className="rx-bar" role="group" aria-label="Send a reaction">
    {EMOJI.map(emoji => (
      <motion.button key={emoji} type="button" className="rx-btn" aria-label={`React ${emoji}`} whileTap={{ scale: 0.8 }} onClick={() => socket.emit("react", { emoji })}>
        {emoji}
      </motion.button>
    ))}
  </div>
);

export default ReactionBar;
