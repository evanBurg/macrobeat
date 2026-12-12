import React, { useContext } from "react";
import { IoAdd, IoMic, IoTv } from "react-icons/io5";
import Sheet from "../Components/Sheet";
import SkipVote from "../Party/SkipVote";
import ReactionGrid from "../Reactions/ReactionGrid";
import { AppContext } from "../AppContext";

const Toggle = ({ icon, label, hint, on, onToggle }) => (
  <button type="button" role="switch" aria-checked={on} className="np-act" onClick={onToggle}>
    {icon}
    <span className="np-act-text">
      <span className="np-act-label">{label}</span>
      {hint && <span className="np-act-hint">{hint}</span>}
    </span>
    <span className={`np-act-switch ${on ? "np-act-switch-on" : ""}`} aria-hidden="true"><i /></span>
  </button>
);

// Reactions stay open so a few can be sent in a row; toggles flip in place
const MoreSheet = ({ song, lyricsOpen, onLyricsPhone, onLyricsTv, onClose }) => {
  const ctx = useContext(AppContext);
  const lyricsOn = !!ctx.settings.lyrics;

  const addToPlaylist = () => {
    onClose();
    ctx.openAddToPlaylist([song]);
  };

  return (
    <Sheet title="React" onClose={onClose} className="np-more">
      <ReactionGrid socket={ctx.socket} />
      <div className="np-acts">
        {lyricsOn && <Toggle icon={<IoMic />} label="Lyrics on this phone" on={lyricsOpen} onToggle={onLyricsPhone} />}
        {ctx.isHost && (
          <Toggle icon={<IoTv />} label="Lyrics on the TV" hint={lyricsOn ? "Turning off hides them on phones too" : "Also lets phones show them"} on={lyricsOn} onToggle={() => onLyricsTv(!lyricsOn)} />
        )}
        <div className="np-more-skip"><SkipVote /></div>
        {ctx.openAddToPlaylist && (
          <button type="button" className="np-act" onClick={addToPlaylist}>
            <IoAdd />
            <span className="np-act-text"><span className="np-act-label">Add to a playlist</span></span>
          </button>
        )}
      </div>
    </Sheet>
  );
};

export default MoreSheet;
