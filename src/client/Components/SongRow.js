import { IoAdd, IoCheckmark, IoMusicalNotes } from "react-icons/io5";
import React, { useContext, useEffect, useRef, useState } from "react";
import { AppContext } from "../AppContext";
import SwipeRow from "./SwipeRow";
import { artistLine } from "./songText";
import { rowActions, trackType } from "./songActions";
import "./songrow.css";

export const Art = ({ image, className = "" }) => (
  <div className={`sr-art ${className}`} style={image ? { backgroundImage: `url("${image}")` } : null}>
    {!image && <IoMusicalNotes />}
  </div>
);

// Tap or long-press opens the context menu; swipe right adds to the queue and left plays next
const SongRow = ({ song, type, subtitle, trailing, number, swipe = true, quickAdd = true, onTap, actions }) => {
  const ctx = useContext(AppContext);
  const [added, setAdded] = useState(false);
  const timer = useRef(null);
  useEffect(() => () => clearTimeout(timer.current), []);

  const kind = type || trackType(ctx, song);
  const open = () => ctx.openContextMenu(song, kind);
  const add = e => {
    e.stopPropagation();
    if (!ctx.Queue) return;
    ctx.Queue.AddToQueue(song);
    setAdded(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setAdded(false), 1200);
  };

  return (
    <SwipeRow {...(actions || (swipe ? rowActions(ctx, song) : {}))} onTap={onTap || open} onLongPress={open}>
      <div className="sr">
        {number ? <span className="sr-num">{number}</span> : <Art image={song.Image} />}
        <div className="sr-info">
          <div className="sr-name">{song.Name}</div>
          <div className="sr-sub">{subtitle ?? artistLine(song)}</div>
        </div>
        {trailing}
        {quickAdd && (
          <button type="button" className={`sr-add ${added ? "sr-added" : ""}`} aria-label={`Add ${song.Name} to queue`} onClick={add}>
            {added ? <IoCheckmark /> : <IoAdd />}
          </button>
        )}
      </div>
    </SwipeRow>
  );
};

export default SongRow;
