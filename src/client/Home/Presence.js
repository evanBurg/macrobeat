import React, { useContext } from "react";
import { AppContext } from "../AppContext";
import { UserAvatar } from "../Components/avatar";
import { IoChevronForward } from "react-icons/io5";

// Everyone connected right now, with how much they've queued if the stats know
const Presence = ({ contributors }) => {
  const { users, userID, isHost, openPeople } = useContext(AppContext);
  if (!users || users.length === 0) return null;

  const plays = new Map((contributors || []).map(c => [c.user.id, c.plays]));

  return (
    <section className="hm-section">
      {isHost ? (
        <button type="button" className="hm-head hm-head-link" aria-label="Who's here. Manage people" onClick={openPeople}>
          <h2>Who's here</h2>
          <span className="hm-head-end">
            <span className="hm-count">{users.length}</span>
            <IoChevronForward />
          </span>
        </button>
      ) : (
        <div className="hm-head">
          <h2>Who's here</h2>
          <span className="hm-count">{users.length}</span>
        </div>
      )}
      <div className="hm-strip">
        {users.map(user => (
          <div className="hm-person" key={user.id}>
            <UserAvatar id={user.id} name={user.name} version={user.avatarVersion} size={52} />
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
