import React from "react";
import { motion } from "motion/react";
import { IoAlertCircle } from "react-icons/io5";
import { HostBadge } from "../People/HostBadge";
import { ScrollLock, overlay } from "../Components/motion";
import { BackClose } from "../Components/backStack";
import "./JoinQr.css";

// The outcome of opening a host link
const HostClaim = ({ result, onClose }) => {
  const { scrim, panel } = overlay();
  return (
  <motion.div className="md-scrim" {...scrim} onClick={onClose}>
    <ScrollLock />
    <BackClose onClose={onClose} />
    <motion.div className="md" role="dialog" aria-label="Host link" onClick={e => e.stopPropagation()} {...panel}>
      <div className="md-center">
        {result.ok ? (
          <>
            <div className="md-title" style={{ border: 0, padding: 0 }}>You're a host now</div>
            <HostBadge />
          </>
        ) : (
          <>
            <IoAlertCircle style={{ fontSize: 40, color: "var(--danger)" }} />
            <div className="md-title" style={{ border: 0, padding: 0 }}>{result.message}</div>
          </>
        )}
        <button type="button" className="mb-button mb-button-primary" onClick={onClose}>OK</button>
      </div>
    </motion.div>
  </motion.div>
  );
};

export default HostClaim;
