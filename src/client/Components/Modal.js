import React from "react";
import { Header } from "../Components/WrapperComponents";
import { motion, AnimatePresence } from "motion/react";
import { ScrollLock, overlay } from "./motion";
import { BackClose } from "./backStack";
import "./overlays.css";

const Dialog = ({ toggleOpen, title, lg, children }) => {
  const { scrim, panel } = overlay();
  return (
    <motion.div className="md-scrim" onClick={toggleOpen} {...scrim}>
      <ScrollLock />
      <BackClose onClose={toggleOpen} />
      <motion.div className={`md ${lg ? "md-lg" : ""}`} onClick={e => e.stopPropagation()} {...panel}>
        <div className="md-title">
          <Header>{title}</Header>
        </div>
        <div className="md-body">{children}</div>
      </motion.div>
    </motion.div>
  );
};

const Modal = ({ open, ...props }) => (
  <AnimatePresence>{open && <Dialog {...props} />}</AnimatePresence>
);

export default Modal;
