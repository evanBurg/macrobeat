import React from "react";
import { IoMusicalNotes } from "react-icons/io5";
import { collageTiles } from "./playlistTools";
import "./playlists.css";

// Up to four covers as a 2x2 grid
const Collage = ({ covers, className = "" }) => {
  const tiles = collageTiles(covers);
  return (
    <div className={`pl-collage pl-collage-${tiles.length} ${className}`} aria-hidden="true">
      {tiles.length === 0 && <span className="pl-collage-empty"><IoMusicalNotes /></span>}
      {tiles.map((src, i) => <i key={i} style={{ backgroundImage: `url("${src}")` }} />)}
    </div>
  );
};

export default Collage;
