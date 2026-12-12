import { IoMusicalNotes, IoSearch } from "react-icons/io5";
import React, { useContext } from "react";
import { AppContext } from "../AppContext";

// The mini player covers what's playing, so Home only needs a nudge when nothing is
const Idle = ({ onSearch }) => {
  const { Queue, loading } = useContext(AppContext);
  if (loading || (Queue && !Queue.Empty && Queue.CurrentSong)) return null;
  return (
    <div className="hm-idle">
      <IoMusicalNotes className="hm-idle-note" />
      <span className="hm-idle-text">Nothing playing yet</span>
      <button type="button" className="mb-button mb-button-primary hm-idle-find" onClick={onSearch}>
        <IoSearch /> Find a song
      </button>
    </div>
  );
};

export default Idle;
