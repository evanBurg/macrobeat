import React from "react";
import { createPortal } from "react-dom";
import { motion } from "motion/react";
import { IoClose } from "react-icons/io5";
import DragSheet from "./DragSheet";
import { ScrollLock, overlay } from "./motion";
import { BackClose } from "./backStack";
import "./sheet.css";

// A bottom sheet over everything. Drag the header down or tap outside to dismiss; use inside AnimatePresence.
const Sheet = ({ title, onClose, className = "", children }) => {
  const { scrim, panel } = overlay();
  return createPortal(
  <motion.div className="sh-scrim" {...scrim} onClick={onClose}>
    <ScrollLock />
    <BackClose onClose={onClose} />
    <DragSheet
      className={`sh ${className}`}
      onDismiss={onClose}
      onClick={e => e.stopPropagation()}
      {...panel}
      role="dialog"
      aria-label={title}
    >
      {start => (
        <>
          <div className="sh-head" onPointerDown={start}>
            <div className="sh-grab" />
            <div className="sh-title">{title}</div>
            <button type="button" className="sh-close" aria-label="Close" title="Close" onPointerDown={e => e.stopPropagation()} onClick={onClose}>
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
};

export default Sheet;
