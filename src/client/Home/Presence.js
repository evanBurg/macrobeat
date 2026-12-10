import React, { useContext } from "react";
import { AppContext } from "../AppContext";
import { avatarUrl } from "../Components/avatar";

// Everyone connected right now, with how much they've queued if the stats know
const Presence = ({ contributors }) => {
  const { users, userID } = useContext(AppContext);
  if (!users || users.length === 0) return null;

  const plays = new Map((contributors || []).map(c => [c.user.id, c.plays]));

  return (
    <section className="hm-section">
      <div className="hm-head">
        <h2>Who's here</h2>
        <span className="hm-count">{users.length}</span>
      </div>
      <div className="hm-strip">
        {users.map(user => (
          <div className="hm-person" key={user.id}>
            <img src={avatarUrl(user.id, user.avatarVersion)} alt="" />
            <span className="hm-person-name">{user.id === userID ? "You" : user.name || "Guest"}</span>
            {plays.has(user.id) && <span className="hm-person-plays">{plays.get(user.id)} plays</span>}
          </div>
        ))}
      </div>
    </section>
  );
};

export default Presence;
