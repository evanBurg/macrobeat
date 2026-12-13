import React from "react";
import { IoDownloadOutline } from "react-icons/io5";
import { Button } from "../Components/WrapperComponents";
import { useInstall } from "./install";
import "./Install.css";

// Settings row: an Install button when the browser offers one, otherwise a short how-to
export const InstallRow = () => {
  const { standalone, canInstall, tip, promptInstall } = useInstall();
  if (standalone || (!canInstall && !tip)) return null;
  return (
    <div className="se-group se-device">
      <div className="se-row">
        <span className="se-text">
          <span className="se-label">Install app</span>
          <span className="se-hint">{canInstall ? "Add Macrobeat to your home screen." : tip}</span>
        </span>
        {canInstall && <Button primary onClick={promptInstall}><IoDownloadOutline /> Install</Button>}
      </div>
    </div>
  );
};
