import React, { useContext, useEffect, useRef, useState } from "react";
import { IoMusicalNotes, IoPause, IoPlay, IoPlaySkipBack, IoPlaySkipForward, IoList, IoVolumeMedium } from "react-icons/io5";
import { AppContext } from "../AppContext";
import { artistLine } from "../Components/songText";
import { UserAvatar } from "../Components/avatar";
import { usePosition } from "../Components/usePosition";
import WaveScrubber from "../Components/WaveScrubber";
import Marquee from "../Components/Marquee";
import PlayingQueue from "../NowPlaying/PlayingQueueDragnDrop";
import Chat from "../Chat/Chat";
import VolumeSlider from "../Components/VolumeSlider";
import { PANEL_TABS } from "./layout";
import "./desktop.css";

// The slider floats over the waveform, so volume costs no extra height in the panel
const VolumeButton = () => {
  const ctx = useContext(AppContext);
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return;
    const away = e => !ref.current?.contains(e.target) && setOpen(false);
    const esc = e => e.key === "Escape" && (e.preventDefault(), setOpen(false));
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", esc, true);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", esc, true);
    };
  }, [open]);
  return (
    <div className="dt-vol" ref={ref}>
      <button type="button" className={`dt-icon ${open ? "dt-icon-on" : ""}`} aria-label="Volume" title="Volume" aria-expanded={open} onClick={() => setOpen(o => !o)}>
        <IoVolumeMedium />
      </button>
      {open && (
        <div className="dt-vol-pop">
          <VolumeSlider value={Number(ctx.volume) || 0} onChange={v => ctx.socket.emit("volume", v)} />
        </div>
      )}
    </div>
  );
};

const NowCard = ({ onOpen, ticking }) => {
  const ctx = useContext(AppContext);
  const song = ctx.Queue && ctx.Queue.CurrentSong;
  const { playing, positionMs, receivedAt, duration } = ctx.playback;
  const seconds = usePosition({ positionMs, receivedAt, ticking, duration });

  if (!song) {
    return (
      <div className="dt-now dt-now-empty">
        <div className="dt-art"><IoMusicalNotes /></div>
        <div className="dt-empty-text">Nothing playing yet</div>
      </div>
    );
  }

  const adder = song.addedBy && ctx.userById(song.addedBy);

  return (
    <div className="dt-now">
      <button type="button" className="dt-art" aria-label="Open Now Playing" title="Open Now Playing" style={song.Image ? { backgroundImage: `url("${song.Image}")` } : null} onClick={onOpen}>
        {!song.Image && <IoMusicalNotes />}
        {adder && (
          <span className="dt-adder">
            <UserAvatar id={adder.id} name={adder.name} version={adder.avatarVersion} size={16} />
            <span>Added by {adder.name || "a guest"}</span>
          </span>
        )}
      </button>
      <div className="dt-meta">
        <Marquee className="dt-song">{song.Name || "Unknown track"}</Marquee>
        <div className="dt-artist">{artistLine(song)}</div>
      </div>
      <WaveScrubber
        seed={song.queueId || song.ID || song.Name}
        position={seconds}
        duration={duration}
        ticking={ticking}
        readOnly={!ctx.isHost}
        onSeek={s => ctx.Queue.Seek(s)}
      />
      <div className="dt-controls">
        <button type="button" className="dt-icon dt-queue-btn" aria-label="Open the queue" title="Open the queue" onClick={ctx.openQueue}>
          <IoList />
        </button>
        {ctx.isHost && (
          <button type="button" className="dt-icon" aria-label="Previous song" title="Previous song" onClick={() => ctx.socket.emit("prevTrack")}>
            <IoPlaySkipBack />
          </button>
        )}
        <button
          type="button"
          className="dt-play"
          aria-label={ctx.canPause ? (playing ? "Pause" : "Play") : playing ? "Playing" : "Paused"}
          title={ctx.canPause ? (playing ? "Pause" : "Play") : "Only the host can pause right now"}
          disabled={!ctx.canPause}
          onClick={ctx.playPause}
        >
          {playing ? <IoPause /> : <IoPlay />}
        </button>
        {ctx.isHost && (
          <button type="button" className="dt-icon" aria-label="Next song" title="Next song" onClick={() => ctx.socket.emit("nextTrack")}>
            <IoPlaySkipForward />
          </button>
        )}
        {ctx.isHost && <VolumeButton />}
      </div>
    </div>
  );
};

const SidePanel = ({ panelTab, onTab, onOpenNowPlaying, ticking, reorderQueue, chatUnread, hidden }) => {
  const ctx = useContext(AppContext);
  const [queueFocus, setQueueFocus] = useState(0);
  const pick = id => {
    if (id === "queue") setQueueFocus(n => n + 1);
    onTab(id);
  };

  return (
    <aside className={`dt-panel ${hidden ? "dt-hidden" : ""}`} aria-label="Now playing">
      <NowCard onOpen={onOpenNowPlaying} ticking={ticking} />
      <div className="dt-tabs" role="tablist">
        {PANEL_TABS.map(({ id, label }) => (
          <button key={id} type="button" role="tab" aria-selected={panelTab === id} className={`dt-ptab ${panelTab === id ? "dt-ptab-on" : ""}`} onClick={() => pick(id)}>
            {label}
            {id === "chat" && chatUnread > 0 && <i className="dt-badge dt-badge-inline" aria-label={`${chatUnread} unread`}>{chatUnread > 9 ? "9+" : chatUnread}</i>}
          </button>
        ))}
      </div>
      <div className="dt-body">
        {panelTab === "queue" && ctx.Queue && <PlayingQueue inline focusTick={queueFocus} queue={ctx.Queue} playing={ctx.playback.playing} reorderQueue={reorderQueue} />}
        {panelTab === "chat" && <Chat />}
      </div>
    </aside>
  );
};

export default SidePanel;
