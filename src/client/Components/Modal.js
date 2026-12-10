import React from "react";
import { Header } from "../Components/WrapperComponents";
import { motion, AnimatePresence } from "motion/react";
import "./overlays.css";

const variants = {
  initial: {
    scale: 0.92,
    opacity: 0
  },
  animate: {
    scale: 1,
    opacity: 1
  }
};

const Modal = props => {
  let { open, toggleOpen, title, lg, children } = props;

  return (
    <AnimatePresence mode="wait">
      {open && (
        <motion.div
          className="md-scrim"
          onClick={toggleOpen}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
        >
          <motion.div
            className={`md ${lg ? "md-lg" : ""}`}
            onClick={e => e.stopPropagation()}
            variants={variants}
            initial="initial"
            animate="animate"
            exit="initial"
          >
            <div className="md-title">
              <Header>{title}</Header>
            </div>
            <div className="md-body">{children}</div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

export default Modal;
