import { IoMusicalNotes, IoList } from "react-icons/io5";
import React, { useContext, useLayoutEffect, useRef, useState } from "react";
import { TILE, wideCollage } from "./collageLayout";
import { AppContext } from "../AppContext";
import { artistLine } from "../Components/songText";
import HeadButton from "./HeadButton";

const MAX = 5;

// Artwork collage of what plays next; tapping it opens the queue
const UpNext = () => {
  const { Queue, openQueue, wide } = useContext(AppContext);
  const empty = !Queue || Queue.Empty;
  const upcoming = empty ? [] : Queue.Array.slice(Queue.CurrentSongIndex + 1);
  const ref = useRef(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    if (!wide || !ref.current) return;
    // Measured before the first paint, so the desktop grid never flashes the phone layout first
    setWidth(ref.current.clientWidth);
    if (typeof ResizeObserver === "undefined") return;
    const watch = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    watch.observe(ref.current);
    return () => watch.disconnect();
  }, [wide]);
  const layout = wide && width > 0 && upcoming.length >= MAX ? wideCollage(width, upcoming.length) : null;
  const shown = upcoming.slice(0, layout ? layout.shown : MAX);
  const grid = layout && { gridTemplateColumns: `repeat(${layout.columns}, 1fr)`, gridTemplateRows: `repeat(2, ${TILE}px)`, aspectRatio: "auto", width: layout.width || "100%", margin: 0 };
  const extra = upcoming.length - shown.length;

  return (
    <section className="hm-section">
      <div className="hm-head">
        <h2>Up next</h2>
        <HeadButton icon={IoList} aria-label="Open queue" onClick={openQueue}>Queue</HeadButton>
      </div>
      <div ref={ref} className={wide ? "hm-collage-wrap" : undefined}>
        {shown.length === 0 ? (
          <div className="hm-note hm-collage-slot">{empty ? "Nothing queued yet. Add a song from Search." : "Nothing after this song. Queue something from Search."}</div>
        ) : (
          <button type="button" className={layout ? "hm-collage hm-collage-fit" : `hm-collage hm-collage-${shown.length}`} style={grid || undefined} aria-label={`Up next: ${shown.map(s => s.Name).join(", ")}. Open queue`} onClick={openQueue}>
            {shown.map((song, index) => (
              <div
                key={song.queueId || index}
                className={`hm-collage-tile ${layout && layout.fillLast && index === layout.columns - 2 ? "hm-collage-tall" : ""}`}
                style={song.Image ? { backgroundImage: `url("${song.Image}")` } : null}
              >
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
      </div>
    </section>
  );
};

export default UpNext;
