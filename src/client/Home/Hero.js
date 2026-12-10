import { IoMusicalNotes, IoPause, IoPlay, IoSearch } from "react-icons/io5";
import React, { useContext } from "react";
import { AppContext } from "../AppContext";
import Equalizer from "../Components/Equalizer";
import { usePosition } from "../Components/usePosition";
import { UserAvatar } from "../Components/avatar";
import { artistLine } from "../Components/songText";

// Now playing card: blurred artwork, a live progress bar and a play/pause control. Tapping it opens Now Playing.
const Hero = ({ onOpen, onSearch }) => {
  const ctx = useContext(AppContext);
  const { Queue, playback, users, loading } = ctx;
  const song = Queue && !Queue.Empty ? Queue.CurrentSong : null;
  const seconds = usePosition({
    positionMs: playback.positionMs,
    receivedAt: playback.receivedAt,
    ticking: playback.status === "playing",
    duration: playback.duration
  });

  if (!song) {
    return (
      <div className="hm-hero hm-hero-empty">
        {loading ? <span className="spinner" /> : <IoMusicalNotes className="hm-hero-note" />}
        <div className="hm-hero-title">{loading ? "Loading" : "Nothing playing yet"}</div>
        {!loading && (
          <button type="button" className="mb-button mb-button-primary" onClick={onSearch}>
            <IoSearch /> Find a song
          </button>
        )}
      </div>
    );
  }

  const adder = song.addedBy && (users || []).find(u => u.id === song.addedBy);
  const pct = playback.duration > 0 ? Math.min(100, (seconds / playback.duration) * 100) : 0;

  return (
    <div
      className="hm-hero"
      role="button"
      tabIndex={0}
      aria-label={`Now playing ${song.Name}. Open`}
      onClick={onOpen}
      onKeyDown={e => (e.key === "Enter" || e.key === " ") && onOpen()}
    >
      <div className="hm-hero-bg" style={song.Image ? { backgroundImage: `url("${song.Image}")` } : null} />
      <div className="hm-hero-body">
        <div className="hm-hero-art" style={song.Image ? { backgroundImage: `url("${song.Image}")` } : null}>
          {!song.Image && <IoMusicalNotes />}
        </div>
        <div className="hm-hero-text">
          <div className="hm-hero-label">
            <Equalizer active={playback.duration > 0 && playback.playing} size={12} />
            Now playing
          </div>
          <div className="hm-hero-title">{song.Name}</div>
          <div className="hm-hero-artist">{artistLine(song)}</div>
          {adder && (
            <div className="hm-hero-chip">
              <UserAvatar profile id={adder.id} name={adder.name} version={adder.avatarVersion} size={20} />
              <span>{adder.name || "a guest"}</span>
            </div>
          )}
        </div>
        <button
          type="button"
          className="hm-hero-play"
          aria-label={playback.playing ? "Pause" : "Play"}
          onClick={e => {
            e.stopPropagation();
            Queue.PlayPause();
          }}
        >
          {playback.playing ? <IoPause /> : <IoPlay />}
        </button>
      </div>
      <div className="hm-hero-bar"><i style={{ width: `${pct}%` }} /></div>
    </div>
  );
};

export default Hero;
