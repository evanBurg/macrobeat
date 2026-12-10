import React from "react";
import { createPortal } from "react-dom";
import { motion } from "motion/react";
import { IoClose } from "react-icons/io5";
import DragSheet from "./DragSheet";
import "./sheet.css";

// A bottom sheet over everything. Drag the header down or tap outside to dismiss; use inside AnimatePresence.
const Sheet = ({ title, onClose, className = "", children }) =>
  createPortal(
  <motion.div className="sh-scrim" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
    <DragSheet
      className={`sh ${className}`}
      onDismiss={onClose}
      onClick={e => e.stopPropagation()}
      initial={{ y: "100%" }}
      animate={{ y: 0 }}
      exit={{ y: "100%" }}
      transition={{ type: "spring", damping: 32, stiffness: 340 }}
      role="dialog"
      aria-label={title}
    >
      {start => (
        <>
          <div className="sh-head" onPointerDown={start}>
            <div className="sh-grab" />
            <div className="sh-title">{title}</div>
            <button type="button" className="sh-close" aria-label="Close" onPointerDown={e => e.stopPropagation()} onClick={onClose}>
              <IoClose />
            </button>
          </div>
          <div className="sh-body">{children}</div>
        </>
      )}
    </DragSheet>
  </motion.div>,
  document.body
);

export default Sheet;
