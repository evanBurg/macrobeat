import { IoChevronUp, IoMusicalNotes, IoPause, IoPlay } from "react-icons/io5";
import React, { useRef } from "react";
import { motion } from "motion/react";
import { artistLine } from "./songText";
import { usePosition } from "./usePosition";
import "./chrome.css";

const DISTANCE = 36;
const VELOCITY = 450;

// Swipe up (or tap) to open Now Playing; the vertical axis locks after ~10px
const MiniPlayer = ({ song, playing, positionMs, receivedAt, ticking, duration, canPause, onOpen, onPlayPause }) => {
  const dragged = useRef(false);
  const seconds = usePosition({ positionMs, receivedAt, ticking, duration });
  const pct = duration > 0 ? Math.min(100, (seconds / duration) * 100) : 0;

  return (
    <motion.div
      className="mp"
      initial={{ y: 40, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      exit={{ y: 40, opacity: 0 }}
      drag="y"
      dragDirectionLock
      dragConstraints={{ top: 0, bottom: 0 }}
      dragElastic={{ top: 0.5, bottom: 0 }}
      dragMomentum={false}
      dragSnapToOrigin
      onPointerDown={() => (dragged.current = false)}
      onDragStart={() => (dragged.current = true)}
      onDragEnd={(e, info) => {
        if (info.offset.y < -DISTANCE || info.velocity.y < -VELOCITY) {
          navigator.vibrate?.(10);
          onOpen();
        }
      }}
    >
      <button type="button" className="mp-main" aria-label="Open Now Playing" onClick={() => !dragged.current && onOpen()}>
        <div className="mp-art" style={song.Image ? { backgroundImage: `url("${song.Image}")` } : null}>
          {!song.Image && <IoMusicalNotes />}
        </div>
        <div className="mp-info">
          <div className="mp-name">{song.Name}</div>
          <div className="mp-artist">{artistLine(song)}</div>
        </div>
      </button>
      {canPause && (
        <button type="button" className="mp-play" aria-label={playing ? "Pause" : "Play"} title={playing ? "Pause" : "Play"} onClick={onPlayPause}>
          {playing ? <IoPause /> : <IoPlay />}
        </button>
      )}
      <button type="button" className="mp-up" aria-label="Open Now Playing" title="Open Now Playing" onClick={onOpen}>
        <IoChevronUp />
      </button>
      <div className="mp-progress"><i style={{ transform: `scaleX(${pct / 100})` }} /></div>
    </motion.div>
  );
};

export default MiniPlayer;
