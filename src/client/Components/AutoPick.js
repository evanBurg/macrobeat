import React from "react";
import { IoSparkles } from "react-icons/io5";
import "./autopick.css";

export const PICKED = "Picked by Macrobeat";

export const isAutoPick = song => !!song && song.autoplay === true;

// Stands in for the adder's avatar on songs the server queued by itself
export const AutoPick = ({ className = "", size }) => (
  <span className={`pick ${className}`} role="img" aria-label={PICKED} title={PICKED} style={size ? { width: size, height: size } : undefined}>
    <IoSparkles />
  </span>
);
