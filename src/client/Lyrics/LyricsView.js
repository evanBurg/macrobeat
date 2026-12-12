import React, { useEffect, useRef } from "react";
import { lineAt } from "./lyricsTools";
import { useLyrics } from "./useLyrics";
import "./lyrics.css";

const reducedMotion = () => window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// Replaces the artwork on Now Playing: synced lines follow `seconds`, plain lyrics just scroll
const LyricsView = ({ status, lyrics, seconds }) => {
  const box = useRef(null);
  const synced = lyrics && Array.isArray(lyrics.synced) && lyrics.synced.length > 0 ? lyrics.synced : null;
  const current = synced ? lineAt(synced, seconds * 1000) : -1;

  useEffect(() => {
    const el = box.current && box.current.querySelector(".ly-on");
    if (!el) return;
    const top = el.offsetTop - box.current.clientHeight / 2 + el.clientHeight / 2;
    box.current.scrollTo({ top, behavior: reducedMotion() ? "auto" : "smooth" });
  }, [current]);

  if (status === "loading") return <div className="ly ly-note" role="status">Finding lyrics...</div>;
  if (status !== "ready") return <div className="ly ly-note" role="status">No lyrics found</div>;

  return (
    <div className="ly" ref={box} aria-label="Lyrics">
      {synced
        ? synced.map((entry, i) =>
            entry.line ? (
              <p key={i} className={`ly-line ${i === current ? "ly-on" : i < current ? "ly-past" : ""}`}>{entry.line}</p>
            ) : (
              <div key={i} className="ly-gap" />
            )
          )
        : lyrics.plain.split("\n").map((line, i) => (line.trim() ? <p key={i} className="ly-line ly-plain">{line}</p> : <div key={i} className="ly-gap" />))}
    </div>
  );
};

// Fetches on mount, so mount it only while the lyrics are showing
export const LyricsPanel = ({ song, seconds }) => {
  const { status, lyrics } = useLyrics(song, true);
  return <LyricsView status={status} lyrics={lyrics} seconds={seconds} />;
};

export default LyricsView;
