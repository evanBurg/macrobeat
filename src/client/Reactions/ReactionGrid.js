import React from "react";
import { motion } from "motion/react";
import BlobEmoji from "./BlobEmoji";
import Sticker from "./Sticker";
import { EMOJI, STICKERS } from "./reactionTools";
import "./ReactionGrid.css";

// Every tap sends one, so a few can go out in a row
const ReactionGrid = ({ socket }) => (
  <>
    <div className="rg-grid" role="group" aria-label="Send a reaction">
      {EMOJI.map(emoji => (
        <motion.button key={emoji} type="button" className="rg-btn" aria-label={`React ${emoji}`} whileTap={{ scale: 0.82 }} onClick={() => socket.emit("react", { emoji })}>
          <BlobEmoji emoji={emoji} size="34px" />
        </motion.button>
      ))}
    </div>
    <div className="rg-grid rg-stickers" role="group" aria-label="Send a sticker">
      {STICKERS.map(id => (
        <motion.button key={id} type="button" className="rg-btn" aria-label={`Send the ${id.replaceAll("-", " ")} sticker`} whileTap={{ scale: 0.82 }} onClick={() => socket.emit("react", { sticker: id })}>
          <Sticker id={id} size="52px" />
        </motion.button>
      ))}
    </div>
  </>
);

export default ReactionGrid;
