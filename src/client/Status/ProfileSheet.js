import React, { useContext, useState } from "react";
import { IoChatbubbleEllipses, IoHandRight, IoPeople, IoPencil } from "react-icons/io5";
import { AppContext } from "../AppContext";
import Sheet from "../Components/Sheet";
import DrawingView from "../Components/DrawingView";
import { UserAvatar } from "../Components/avatar";
import { formatTime } from "../Components/time";
import { HostBadge } from "../People/HostBadge";
import { isActive } from "./statusTools";

// A person's card: what they're up to, who they are, and a way to poke or whisper
const ProfileSheet = ({ userId, onClose }) => {
  const ctx = useContext(AppContext);
  const [poked, setPoked] = useState(false);
  const user = ctx.userById(userId);
  const me = userId === ctx.userID;
  const online = (ctx.users || []).some(u => u.id === userId);
  const status = isActive(ctx.statuses[userId]) ? ctx.statuses[userId] : null;
  const name = me ? ctx.User.user : user && user.name;

  const poke = () => {
    ctx.socket.emit("poke", { userId });
    setPoked(true);
    setTimeout(() => setPoked(false), 2500);
  };

  const go = fn => () => {
    onClose();
    fn();
  };

  return (
    <Sheet title="Profile" onClose={onClose}>
      <div className="pf">
        {/* What they're up to comes first, as a speech bubble above their face */}
        {status && (
          <div className="pf-status pf-status-top">
            {status.text && <div className="pf-status-text">{status.text}</div>}
            {status.drawing && <DrawingView drawing={status.drawing} label={`${name || "Their"} drawing`} />}
            <div className="pf-status-time">Set at {formatTime(status.updatedAt)}</div>
          </div>
        )}
        <UserAvatar id={userId} name={name} version={me ? ctx.User.avatarVersion : user && user.avatarVersion} size={112} />
        <div className="pf-name">
          {name || "Guest"}
          {(me ? ctx.isHost : user && user.role === "host") && <HostBadge />}
        </div>
        <div className={`pf-state ${online ? "pf-online" : ""}`}>
          <i />
          {online ? "Here now" : "Not here right now"}
        </div>


        <div className="pf-actions">
          {me ? (
            <button type="button" className="mb-button pf-wide" onClick={go(() => ctx.settingsOpen(true))}>
              <IoPencil /> Edit profile and status
            </button>
          ) : (
            <>
              <button type="button" className="mb-button mb-button-primary" disabled={poked} onClick={poke}>
                <IoHandRight /> {poked ? "Poked" : "Poke"}
              </button>
              <button type="button" className="mb-button" onClick={go(() => ctx.openWhisper(userId))}>
                <IoChatbubbleEllipses /> Whisper
              </button>
            </>
          )}
          {ctx.isHost && (
            <button type="button" className="mb-button pf-wide" onClick={go(ctx.openPeople)}>
              <IoPeople /> Manage people
            </button>
          )}
        </div>
      </div>
    </Sheet>
  );
};

export default ProfileSheet;
