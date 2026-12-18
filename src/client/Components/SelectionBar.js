import { IoAddCircleOutline, IoClose, IoList, IoListCircle, IoPlaySkipForward, IoRemoveCircleOutline, IoShuffle, IoTrash } from "react-icons/io5";
import React, { useContext, useEffect } from "react";
import { AnimatePresence, motion } from "motion/react";
import { AppContext } from "../AppContext";
import { trackType } from "./songActions";
import { allPicked, songsOf } from "./selection";
import { planActions, runAction } from "./selectionActions";
import { plural } from "../Library/libraryTools";
import ScrollRow from "./ScrollRow";
import "./selection.css";

const LOOK = {
  queue: { icon: IoList, label: "Queue", title: "Add to queue" },
  next: { icon: IoPlaySkipForward, label: "Next", title: "Play next" },
  shuffle: { icon: IoShuffle, label: "Shuffle", title: "Shuffle in, playing next" },
  playlist: { icon: IoListCircle, label: "Playlist", title: "Add to playlist" },
  save: { icon: IoAddCircleOutline, label: "Save", title: "Add to library" },
  unsave: { icon: IoRemoveCircleOutline, label: "Unsave", title: "Remove from library" },
  playlistRemove: { icon: IoTrash, label: "Remove", title: "Remove from playlist" },
  queueNext: { icon: IoPlaySkipForward, label: "Next", title: "Move to play next" },
  queueRemove: { icon: IoTrash, label: "Remove", title: "Remove from queue" }
};

const Bar = ({ ctx }) => {
  const sel = ctx.selection;
  const songs = songsOf(sel);
  const current = ctx.Queue && ctx.Queue.CurrentSong;
  const plan = planActions({
    songs,
    scope: sel.scope,
    isHost: ctx.isHost,
    userID: ctx.userID,
    inLibrary: song => trackType(ctx, song) === "song",
    currentId: current && current.queueId
  });

  const run = action => {
    if (action.key === "playlist") {
      ctx.openAddToPlaylist(action.songs);
      return sel.clear();
    }
    if (runAction(ctx, action, sel.scope)) sel.clear();
  };

  return (
    <motion.div className="sb" role="toolbar" aria-label="Selected songs" initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }} transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}>
      <div className="sb-head">
        <button type="button" className="sb-close" aria-label="Cancel selection" title="Cancel selection" onClick={sel.clear}>
          <IoClose />
        </button>
        <div className="sb-count" aria-live="polite">{plural(sel.count, "song")} selected</div>
        {sel.scope && (
          <button type="button" className="sb-all" disabled={allPicked(sel)} onClick={sel.selectAll}>
            {allPicked(sel) ? "All selected" : "Select all"}
          </button>
        )}
      </div>
      <ScrollRow className="sb-actions">
        {plan.map(action => {
          const { icon: Icon, label, title } = LOOK[action.key];
          return (
            <button key={action.key} type="button" className={`sb-act ${action.key.endsWith("emove") ? "sb-danger" : ""}`} aria-label={title} title={title} onClick={() => run(action)}>
              <Icon />
              <span>{label}</span>
            </button>
          );
        })}
      </ScrollRow>
    </motion.div>
  );
};

// Pinned at the bottom while songs are picked, over the tab bar and mini player
const SelectionBar = () => {
  const ctx = useContext(AppContext);
  const active = !!ctx.selection && ctx.selection.active;
  useEffect(() => {
    document.body.classList.toggle("sel-on", active);
    return () => document.body.classList.remove("sel-on");
  }, [active]);
  return <AnimatePresence>{active && <Bar key="bar" ctx={ctx} />}</AnimatePresence>;
};

export default SelectionBar;
