import React, { useContext, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { IoBrowsersOutline, IoMusicalNotes, IoPause, IoPlay } from "react-icons/io5";
import { AppContext } from "../AppContext";
import { artistLine } from "../Components/songText";
import { EMOJI } from "../Reactions/reactionTools";
import BlobEmoji from "../Reactions/BlobEmoji";
import { PIP_SIZE, copyStyles, followTheme, pipSupported } from "./pip";

const MiniCard = ({ song, playing, canPause, onPlayPause, socket }) => (
  <div className="pop">
    <div className="pop-art" style={song.Image ? { backgroundImage: `url("${song.Image}")` } : null}>
      {!song.Image && <IoMusicalNotes />}
    </div>
    <div className="pop-main">
      <div className="pop-name">{song.Name}</div>
      <div className="pop-artist">{artistLine(song)}</div>
      <div className="pop-row">
        {canPause && (
          <button type="button" className="pop-play" aria-label={playing ? "Pause" : "Play"} title={playing ? "Pause" : "Play"} onClick={onPlayPause}>
            {playing ? <IoPause /> : <IoPlay />}
          </button>
        )}
        <div className="pop-react" role="group" aria-label="Send a reaction">
          {EMOJI.slice(0, 5).map(emoji => (
            <button key={emoji} type="button" className="pop-emoji" aria-label={`React ${emoji}`} title={`React ${emoji}`} onClick={() => socket.emit("react", { emoji })}>
              <BlobEmoji emoji={emoji} size="22px" />
            </button>
          ))}
        </div>
      </div>
    </div>
  </div>
);

// Pops a small player into its own always-on-top window with Chrome's Document Picture-in-Picture
const PopoutButton = () => {
  const ctx = useContext(AppContext);
  const [win, setWin] = useState(null);
  const stop = useRef(null);
  const song = ctx.Queue && ctx.Queue.CurrentSong;

  useEffect(() => () => stop.current && stop.current(), []);

  if (!pipSupported()) return null;

  const open = async () => {
    if (win) return win.close();
    try {
      const next = await window.documentPictureInPicture.requestWindow(PIP_SIZE);
      copyStyles(document, next.document);
      next.document.body.className = "pop-body";
      const unfollow = followTheme(document, next.document);
      stop.current = () => {
        unfollow();
        next.close();
      };
      next.addEventListener("pagehide", () => {
        unfollow();
        stop.current = null;
        setWin(null);
      });
      setWin(next);
    } catch {
      ctx.notify("Couldn't open the mini player");
    }
  };

  return (
    <>
      <button type="button" className={`dt-icon ${win ? "dt-icon-on" : ""}`} aria-label="Pop out mini player" title={win ? "Close the mini player" : "Pop out mini player"} onClick={open}>
        <IoBrowsersOutline />
      </button>
      {win && song && createPortal(<MiniCard song={song} playing={ctx.playback.playing} canPause={ctx.canPause} onPlayPause={ctx.playPause} socket={ctx.socket} />, win.document.body)}
    </>
  );
};

export default PopoutButton;
