import React from "react";
import { AnimatePresence, motion } from "motion/react";
import { UserAvatar } from "../Components/avatar";

export const Notices = ({ items }) => (
  <div className="sp-notices">
    <AnimatePresence>
      {items.map(n => (
        <motion.div
          key={n.id}
          className="sp-notice"
          initial={{ opacity: 0, y: -16 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -16 }}
          transition={{ duration: 0.4 }}
        >
          {n.avatar && <UserAvatar id={n.avatar.id} name={n.avatar.name} version={n.avatar.version} size="calc(var(--u) * 2.8)" className="sp-ua" />}
          <div className="sp-notice-text">{n.text}</div>
          {n.tail && <div className="sp-notice-tail">{n.tail}</div>}
        </motion.div>
      ))}
    </AnimatePresence>
  </div>
);
