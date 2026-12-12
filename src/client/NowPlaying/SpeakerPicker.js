import { IoCheckmarkCircle, IoVolumeMedium } from "react-icons/io5";
import React from "react";

// Hosts choose which connected speaker plays; the rest stand by
const SpeakerPicker = ({ speakers, socket }) => (
  <div className="pq-speakers" role="radiogroup" aria-label="Speaker">
    <div className="pq-speakers-label"><IoVolumeMedium /> Speaker</div>
    {speakers.map(speaker => (
      <button
        type="button"
        key={speaker.id}
        role="radio"
        aria-checked={speaker.active}
        className={`pq-speaker ${speaker.active ? "pq-speaker-on" : ""}`}
        onClick={() => !speaker.active && socket.emit("speaker:select", { speakerId: speaker.id })}
      >
        {speaker.active && <IoCheckmarkCircle />}
        <span>{speaker.name}</span>
        {!speaker.active && <small>Standby</small>}
      </button>
    ))}
  </div>
);

export default SpeakerPicker;
