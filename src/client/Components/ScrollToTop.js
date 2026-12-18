import React from "react";
import { IoArrowUp } from "react-icons/io5";
import "./chrome.css";
import { motion } from "motion/react";

export default props => (
  <motion.button
    type="button"
    aria-label="Scroll to top" title="Scroll to top"
    initial={{ scale: 0 }}
    animate={{ scale: 1 }}
    exit={{ scale: 0 }}
    className="stt"
    onClick={props.onClick}
  >
    <IoArrowUp />
  </motion.button>
);
