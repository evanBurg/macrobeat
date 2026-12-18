import React, { useContext } from "react";
import { AppContext } from "../AppContext";
import { UserAvatar } from "../Components/avatar";
import { IoChevronForward, IoQrCode } from "react-icons/io5";
import HeadButton from "./HeadButton";
import ScrollRow from "../Components/ScrollRow";
import { plural } from "../Library/libraryTools";
import { isActive } from "../Status/statusTools";
import "../Status/status.css";

// Everyone connected right now, with how much they've queued if the stats know
const Presence = ({ contributors }) => {
  const { users, userID, isHost, openPeople, openJoinQr, statuses, wiggleId } = useContext(AppContext);
  if (!users) {
    return (
      <section className="hm-section" aria-hidden="true">
        <div className="hm-head"><h2>Who's here</h2></div>
        <ScrollRow className="hm-strip">
          {Array.from({ length: 4 }, (_, i) => <span className="hm-person" key={i}><i className="skeleton hm-avatar-skel" /></span>)}
        </ScrollRow>
      </section>
    );
  }
  if (users.length === 0) return null;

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
        <HeadButton icon={IoQrCode} aria-label="Show join QR code" onClick={openJoinQr}>Invite</HeadButton>
      </div>
      <ScrollRow className="hm-strip">
        {users.map(user => (
          <div className="hm-person" key={user.id}>
            <span className="hm-avatar">
              <UserAvatar profile className={wiggleId === user.id ? "ua-wiggle" : ""} id={user.id} name={user.name} version={user.avatarVersion} size={52} />
              {isActive(statuses[user.id]) && <i className="st-dot" title="Has a status" />}
            </span>
            <span className="hm-person-name">{user.id === userID ? "You" : user.name || "Guest"}</span>
            {user.role === "host" && <span className="hm-person-host">Host</span>}
            {plays.has(user.id) && <span className="hm-person-plays">{plural(plays.get(user.id), "play")}</span>}
          </div>
        ))}
      </ScrollRow>
    </section>
  );
};

export default Presence;
