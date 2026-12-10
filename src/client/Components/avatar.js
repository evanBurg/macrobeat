import React, { useContext, useState } from "react";
import { AppContext } from "../AppContext";
import { avatarUrl, initialsOf, hueOf } from "./avatarName";

export { avatarUrl };

// A person's picture, or coloured initials when it can't be loaded (old accounts have none).
// With `profile`, tapping it opens that person's profile sheet.
export const UserAvatar = ({ id, name, version, src: override, size = 40, className = "", title, profile }) => {
  const src = override || avatarUrl(id, version);
  const [failed, setFailed] = useState(null);
  const { openProfile } = useContext(AppContext);
  const style = { width: size, height: size };

  const face =
    !src || failed === src ? (
      <span
        className={`ua ua-initials ${className}`}
        role="img"
        aria-label={name || "Guest"}
        title={title}
        style={{ ...style, fontSize: typeof size === "number" ? Math.max(10, Math.round(size * 0.4)) : "1.1rem", background: `hsl(${hueOf(name || id)} 45% 32%)` }}
      >
        {initialsOf(name)}
      </span>
    ) : (
      <img className={`ua ${className}`} src={src} alt={name || ""} title={title} style={style} onError={() => setFailed(src)} />
    );

  if (!profile || !openProfile || !id) return face;
  return (
    <button
      type="button"
      className="ua-open"
      aria-label={`${name || "Guest"}'s profile`}
      onPointerDown={e => e.stopPropagation()}
      onClick={e => {
        e.stopPropagation();
        openProfile(id);
      }}
    >
      {face}
    </button>
  );
};
