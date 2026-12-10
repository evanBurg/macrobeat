import React from "react";
import { lineAt, nextLine } from "./lyricsTools";
import { useLyrics } from "./useLyrics";
import "./lyrics.css";

// The line being sung and the one after it, big, under the title. Only synced lyrics can follow along.
const TvLyrics = ({ song, enabled, seconds }) => {
  const { status, lyrics } = useLyrics(song, enabled);
  const synced = lyrics && Array.isArray(lyrics.synced) && lyrics.synced.length > 0 ? lyrics.synced : null;
  if (status === "idle" || status === "none" || (status === "ready" && !synced)) return null;
  const index = synced ? lineAt(synced, seconds * 1000) : -1;
  const current = index >= 0 ? synced[index].line : "";
  const next = synced ? nextLine(synced, index) : "";
  return (
    <div className="ly-tv" aria-live="off">
      <div className="ly-tv-now">{current}</div>
      <div className="ly-tv-next">{current || index < 0 ? next : ""}</div>
    </div>
  );
};

export default TvLyrics;
