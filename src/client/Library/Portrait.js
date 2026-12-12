import React from "react";
import { initialsOf, hueOf } from "../Components/avatarName";
import { hasPicture } from "./libraryTools";

// A round artist photo, or coloured initials when there isn't one
export const Portrait = ({ name, image, className = "" }) =>
  hasPicture(image) ? (
    <span className={`lb-portrait ${className}`} style={{ backgroundImage: `url("${image}")` }} role="img" aria-label={name} />
  ) : (
    <span className={`lb-portrait lb-initials ${className}`} style={{ background: `linear-gradient(145deg, hsl(${hueOf(name)} 45% 38%), hsl(${(hueOf(name) + 40) % 360} 45% 24%))` }} aria-label={name} role="img">
      {initialsOf(name)}
    </span>
  );
