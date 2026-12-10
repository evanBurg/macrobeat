import React, { useLayoutEffect, useMemo, useRef, useState } from "react";
import { lineAt, tvRows } from "./lyricsTools";
import { useLyrics } from "./useLyrics";
import "./lyrics.css";

const BEFORE = 2;
const AFTER = 3;
const GAP_EM = 0.5;

export const useSyncedLyrics = (song, enabled) => {
  const { lyrics } = useLyrics(song, enabled);
  const synced = lyrics && Array.isArray(lyrics.synced) && lyrics.synced.length > 0 ? lyrics.synced : null;
  return useMemo(() => (synced ? tvRows(synced) : null), [synced]);
};

export const WithLyrics = ({ song, enabled, children }) => children(useSyncedLyrics(song, enabled));

// Lets the sweep start part way through a line when the TV joins late
const Fill = ({ text, row, seconds }) => {
  const [elapsed] = useState(() => Math.max(0, seconds * 1000 - row.timeMs));
  return <span className="ly-tv-fill" style={{ animationDuration: `${row.durationMs}ms`, animationDelay: `${-elapsed}ms` }}>{text}</span>;
};

// Lines slide up one at a time. Positions are set straight on the elements so a new line costs no React work per frame.
const TvLyrics = ({ rows, seconds }) => {
  const index = lineAt(rows, seconds * 1000);
  const first = Math.max(0, index - BEFORE);
  const last = Math.min(rows.length - 1, index + AFTER);
  const nodes = useRef(new Map());

  useLayoutEffect(() => {
    const cur = nodes.current.get(index);
    const em = parseFloat(getComputedStyle(cur || document.body).fontSize) || 16;
    const gap = em * GAP_EM;
    const y = new Map();
    if (cur) y.set(index, 0);
    let edge = cur ? cur.offsetHeight / 2 : 0;
    for (let i = index + 1; i <= last; i++) {
      const el = nodes.current.get(i);
      if (!el) continue;
      y.set(i, edge + gap + el.offsetHeight / 2);
      edge += gap + el.offsetHeight;
    }
    edge = cur ? -cur.offsetHeight / 2 : 0;
    for (let i = index - 1; i >= first; i--) {
      const el = nodes.current.get(i);
      if (!el) continue;
      y.set(i, edge - gap - el.offsetHeight / 2);
      edge -= gap + el.offsetHeight;
    }
    nodes.current.forEach((el, i) => {
      if (!y.has(i)) return;
      const fresh = !el.dataset.placed;
      if (fresh) el.style.transition = "none";
      el.style.setProperty("--y", `${y.get(i)}px`);
      if (fresh) {
        el.getBoundingClientRect();
        el.style.transition = "";
        el.dataset.placed = "1";
      }
    });
  }, [index, first, last, rows]);

  const items = [];
  for (let i = first; i <= last; i++) {
    const row = rows[i];
    const offset = i - index;
    const now = offset === 0 && index >= 0;
    const text = row.gap ? "♪" : row.line;
    items.push(
      <div
        key={i}
        ref={el => (el ? nodes.current.set(i, el) : nodes.current.delete(i))}
        className={`ly-tv-line ly-tv-o${Math.max(-2, Math.min(3, offset))} ${row.gap ? "ly-tv-gap" : ""}`}
      >
        {now && !row.gap ? <Fill key={i} text={text} row={row} seconds={seconds} /> : text}
      </div>
    );
  }
  return <div className="ly-tv-band" aria-live="off">{items}</div>;
};

export default TvLyrics;
