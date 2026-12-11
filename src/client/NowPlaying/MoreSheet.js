import React from "react";
import { motion } from "motion/react";
import Sheet from "../Components/Sheet";
import SkipVote from "../Party/SkipVote";
import BlobEmoji from "../Reactions/BlobEmoji";
import Sticker from "../Reactions/Sticker";
import { EMOJI, STICKERS } from "../Reactions/reactionTools";

// Reactions stay open so a few can be sent in a row
const MoreSheet = ({ socket, onClose }) => (
  <Sheet title="React" onClose={onClose} className="np-more">
    <div className="np-more-grid" role="group" aria-label="Send a reaction">
      {EMOJI.map(emoji => (
        <motion.button key={emoji} type="button" className="np-more-btn" aria-label={`React ${emoji}`} whileTap={{ scale: 0.82 }} onClick={() => socket.emit("react", { emoji })}>
          <BlobEmoji emoji={emoji} size="34px" />
        </motion.button>
      ))}
    </div>
    <div className="np-more-grid np-more-stickers" role="group" aria-label="Send a sticker">
      {STICKERS.map(id => (
        <motion.button key={id} type="button" className="np-more-btn" aria-label={`Send the ${id.replaceAll("-", " ")} sticker`} whileTap={{ scale: 0.82 }} onClick={() => socket.emit("react", { sticker: id })}>
          <Sticker id={id} size="52px" />
        </motion.button>
      ))}
    </div>
    <div className="np-more-skip"><SkipVote /></div>
  </Sheet>
);

export default MoreSheet;
