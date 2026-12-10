import { useEffect, useState } from "react";
import { hasLyrics, lyricsUrl } from "./lyricsTools";

const IDLE = { status: "idle", lyrics: null };

// status: idle (off), loading, ready or none
export const useLyrics = (song, enabled) => {
  const queueId = song ? song.queueId : null;
  const [state, setState] = useState(IDLE);

  useEffect(() => {
    const url = enabled ? lyricsUrl({ queueId }) : null;
    if (!url) {
      setState(IDLE);
      return;
    }
    const controller = new AbortController();
    setState({ status: "loading", lyrics: null });
    fetch(url, { signal: controller.signal })
      .then(res => (res.ok ? res.json() : null))
      .then(lyrics => setState(hasLyrics(lyrics) ? { status: "ready", lyrics } : { status: "none", lyrics: null }))
      .catch(err => err.name !== "AbortError" && setState({ status: "none", lyrics: null }));
    return () => controller.abort();
  }, [queueId, enabled]);

  return state;
};
