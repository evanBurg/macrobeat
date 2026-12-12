import { IoMusicalNotes, IoList } from "react-icons/io5";
import React, { useContext } from "react";
import { AppContext } from "../AppContext";
import { artistLine } from "../Components/songText";
import HeadButton from "./HeadButton";

const MAX = 5;

// Artwork collage of what plays next; tapping it opens the queue
const UpNext = () => {
  const { Queue, openQueue } = useContext(AppContext);
  const empty = !Queue || Queue.Empty;
  const upcoming = empty ? [] : Queue.Array.slice(Queue.CurrentSongIndex + 1);
  const shown = upcoming.slice(0, MAX);
  const extra = upcoming.length - shown.length;

  return (
    <section className="hm-section">
      <div className="hm-head">
        <h2>Up next</h2>
        <HeadButton icon={IoList} aria-label="Open queue" onClick={openQueue}>Queue</HeadButton>
      </div>
      {shown.length === 0 ? (
        <div className="hm-note hm-collage-slot">{empty ? "Nothing queued yet. Add a song from Search." : "Nothing after this song. Queue something from Search."}</div>
      ) : (
        <button type="button" className={`hm-collage hm-collage-${shown.length}`} aria-label={`Up next: ${shown.map(s => s.Name).join(", ")}. Open queue`} onClick={openQueue}>
          {shown.map((song, index) => (
            <div key={song.queueId || index} className="hm-collage-tile" style={song.Image ? { backgroundImage: `url("${song.Image}")` } : null}>
              {!song.Image && <IoMusicalNotes />}
              {index === 0 && (
                <div className="hm-collage-label">
                  <strong>{song.Name}</strong>
                  <span>{artistLine(song)}</span>
                </div>
              )}
              {index === shown.length - 1 && extra > 0 && <div className="hm-collage-more">+{extra}</div>}
            </div>
          ))}
        </button>
      )}
    </section>
  );
};

export default UpNext;
