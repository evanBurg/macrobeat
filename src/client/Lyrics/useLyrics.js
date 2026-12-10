import { useEffect, useState } from "react";
import { hasLyrics, lyricsUrl } from "./lyricsTools";

const IDLE = { status: "idle", lyrics: null };
const MAX_KEPT = 20;

// Finished lookups by queue item, so a song fetched ahead of time shows its lyrics the moment it starts
const known = new Map();
const pending = new Map();

// Misses are not kept: the server may still find lyrics once the song has its catalog title
const remember = (queueId, state) => {
  if (state.status !== "ready") return state;
  known.set(queueId, state);
  if (known.size > MAX_KEPT) known.delete(known.keys().next().value);
  return state;
};

const load = queueId => {
  if (pending.has(queueId)) return pending.get(queueId);
  const request = fetch(lyricsUrl({ queueId }))
    .then(res => (res.ok ? res.json() : null))
    .then(lyrics => remember(queueId, hasLyrics(lyrics) ? { status: "ready", lyrics } : { status: "none", lyrics: null }))
    .catch(() => ({ status: "none", lyrics: null }))
    .finally(() => pending.delete(queueId));
  pending.set(queueId, request);
  return request;
};

/** Start fetching a song's lyrics before it plays. */
export const prefetchLyrics = song => {
  const queueId = song ? song.queueId : null;
  if (queueId && !known.has(queueId)) load(queueId);
};

// status: idle (off), loading, ready or none
export const useLyrics = (song, enabled) => {
  const queueId = song ? song.queueId : null;
  const [state, setState] = useState(IDLE);

  useEffect(() => {
    if (!enabled || !lyricsUrl({ queueId })) {
      setState(IDLE);
      return;
    }
    if (known.has(queueId)) {
      setState(known.get(queueId));
      return;
    }
    let live = true;
    setState({ status: "loading", lyrics: null });
    load(queueId).then(result => live && setState(result));
    return () => {
      live = false;
    };
  }, [queueId, enabled]);

  return state;
};
