import React, { useState } from "react";
import { avatarUrl, initialsOf, hueOf } from "./avatarName";

export { avatarUrl };

// A person's picture, or coloured initials when it can't be loaded (old accounts have none)
export const UserAvatar = ({ id, name, version, src: override, size = 40, className = "", title }) => {
  const src = override || avatarUrl(id, version);
  const [failed, setFailed] = useState(null);
  const style = { width: size, height: size };

  if (!src || failed === src) {
    return (
      <span
        className={`ua ua-initials ${className}`}
        role="img"
        aria-label={name || "Guest"}
        title={title}
        style={{ ...style, fontSize: typeof size === "number" ? Math.max(10, Math.round(size * 0.4)) : "1.1rem", background: `hsl(${hueOf(name || id)} 45% 32%)` }}
      >
        {initialsOf(name)}
      </span>
    );
  }

  return <img className={`ua ${className}`} src={src} alt={name || ""} title={title} style={style} onError={() => setFailed(src)} />;
};
