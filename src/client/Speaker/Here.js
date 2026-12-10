import React from "react";
import { UserAvatar } from "../Components/avatar";

const MAX = 10;

export const Here = ({ users }) => {
  if (users.length === 0) return null;
  const shown = users.slice(0, MAX);
  const more = users.length - shown.length;
  return (
    <div className="sp-here">
      <div className="sp-next-label">Who's here</div>
      <div className="sp-here-row">
        {shown.map(u => (
          <UserAvatar key={u.id} id={u.id} name={u.name} version={u.avatarVersion} size="calc(var(--u) * 2.8)" className="sp-ua sp-here-ua" title={u.name} />
        ))}
        {more > 0 && <span className="sp-here-more">+{more}</span>}
      </div>
    </div>
  );
};
