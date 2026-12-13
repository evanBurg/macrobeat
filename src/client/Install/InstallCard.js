import React from "react";
import { IoClose, IoDownloadOutline } from "react-icons/io5";
import { useInstall } from "./install";
import "./Install.css";

// Home nudge, only when the browser can actually install the app and it hasn't been waved away
export const InstallCard = () => {
  const { showCard, promptInstall, dismissCard } = useInstall();
  if (!showCard) return null;
  return (
    <div className="in-card">
      <IoDownloadOutline className="in-card-icon" />
      <span className="in-card-text">Install Macrobeat</span>
      <button type="button" className="mb-button mb-button-primary" onClick={promptInstall}>Install</button>
      <button type="button" className="in-card-close" aria-label="Dismiss" onClick={dismissCard}><IoClose /></button>
    </div>
  );
};
