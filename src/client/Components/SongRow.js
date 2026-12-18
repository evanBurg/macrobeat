import { IoAdd, IoCheckmark, IoMusicalNotes } from "react-icons/io5";
import React, { useContext, useEffect, useRef, useState } from "react";
import { AppContext } from "../AppContext";
import SwipeRow from "./SwipeRow";
import { ScopeContext } from "./SelectionScope";
import { clickPick, songKey } from "./selection";
import { artistLine } from "./songText";
import { rowActions, trackType } from "./songActions";
import "./songrow.css";

export const Art = ({ image, className = "" }) => (
  <div className={`sr-art ${className}`} style={image ? { backgroundImage: `url("${image}")` } : null}>
    {!image && <IoMusicalNotes />}
  </div>
);

// Tap opens the context menu, swipe right adds to the queue and left plays next.
// Long-press starts picking songs; then a tap picks or unpicks.
const SongRow = ({ song, type, subtitle, trailing, number, swipe = true, quickAdd = true, onTap, actions }) => {
  const ctx = useContext(AppContext);
  const scope = useContext(ScopeContext);
  const [added, setAdded] = useState(false);
  const timer = useRef(null);
  useEffect(() => () => clearTimeout(timer.current), []);

  const kind = type || trackType(ctx, song);
  const open = () => ctx.openContextMenu(song, kind);
  const picking = !!ctx.selection && ctx.selection.active;
  const picked = picking && ctx.selection.has(songKey(song));
  const pick = () => ctx.selection.toggle(song, scope);
  const tap = e => {
    const mode = ctx.selection && clickPick(e);
    if (mode === "range") return ctx.selection.range(song, scope);
    if (mode === "toggle" || picking) return pick();
    return (onTap || open)(e);
  };
  const add = e => {
    e.stopPropagation();
    if (!ctx.Queue) return;
    ctx.Queue.AddToQueue(song);
    setAdded(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setAdded(false), 1200);
  };

  return (
    <SwipeRow
      {...(picking ? {} : actions || (swipe ? rowActions(ctx, song) : {}))}
      onTap={tap}
      onLongPress={!picking && ctx.selection ? pick : undefined}
    >
      <div className={`sr ${picked ? "sr-picked" : ""}`}>
        {number ? <span className="sr-num">{number}</span> : <Art image={song.Image} />}
        <div className="sr-info">
          <div className="sr-name">{song.Name}</div>
          <div className="sr-sub">{subtitle ?? artistLine(song)}</div>
        </div>
        {trailing}
        {picking && (
          <span className={`sr-check ${picked ? "sr-on" : ""}`} role="checkbox" aria-checked={picked} aria-label={`Select ${song.Name}`}>
            {picked && <IoCheckmark />}
          </span>
        )}
        {!picking && quickAdd && (
          <button type="button" className={`sr-add ${added ? "sr-added" : ""}`} aria-label={`Add ${song.Name} to queue`} title="Add to queue" onClick={add}>
            {added ? <IoCheckmark /> : <IoAdd />}
          </button>
        )}
      </div>
    </SwipeRow>
  );
};

export default SongRow;
