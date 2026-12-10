import React, { useContext } from "react";
import { AppContext } from "../AppContext";
import { UserAvatar } from "../Components/avatar";
import { IoChevronForward, IoQrCode } from "react-icons/io5";
import { isActive } from "../Status/statusTools";
import "../Status/status.css";

// Everyone connected right now, with how much they've queued if the stats know
const Presence = ({ contributors }) => {
  const { users, userID, isHost, openPeople, openJoinQr, statuses, wiggleId } = useContext(AppContext);
  if (!users || users.length === 0) return null;

  const plays = new Map((contributors || []).map(c => [c.user.id, c.plays]));

  return (
    <section className="hm-section">
      <div className="hm-head">
        {isHost ? (
          <button type="button" className="hm-head-link" aria-label="Who's here. Manage people" onClick={openPeople}>
            <h2>Who's here</h2>
            <span className="hm-count">{users.length}</span>
            <IoChevronForward className="hm-head-chev" />
          </button>
        ) : (
          <div className="hm-head-link">
            <h2>Who's here</h2>
            <span className="hm-count">{users.length}</span>
          </div>
        )}
        <button type="button" className="hm-qr" aria-label="Show join QR code" onClick={openJoinQr}>
          <IoQrCode /> Invite
        </button>
      </div>
      <div className="hm-strip">
        {users.map(user => (
          <div className="hm-person" key={user.id}>
            <span className="hm-avatar">
              <UserAvatar profile className={wiggleId === user.id ? "ua-wiggle" : ""} id={user.id} name={user.name} version={user.avatarVersion} size={52} />
              {isActive(statuses[user.id]) && <i className="st-dot" title="Has a status" />}
            </span>
            <span className="hm-person-name">{user.id === userID ? "You" : user.name || "Guest"}</span>
            {user.role === "host" && <span className="hm-person-host">Host</span>}
            {plays.has(user.id) && <span className="hm-person-plays">{plays.get(user.id)} plays</span>}
          </div>
        ))}
      </div>
    </section>
  );
};

export default Presence;
