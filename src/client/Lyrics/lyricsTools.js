// Index of the line being sung at `ms`: the last line that has started (-1 before the first)
export const lineAt = (synced, ms) => {
  if (!Array.isArray(synced) || synced.length === 0 || !(ms >= synced[0].timeMs)) return -1;
  let low = 0;
  let high = synced.length - 1;
  while (low < high) {
    const mid = (low + high + 1) >> 1;
    if (synced[mid].timeMs <= ms) low = mid;
    else high = mid - 1;
  }
  return low;
};

// The next line that has words in it (gaps are empty strings)
export const nextLine = (synced, index) => {
  for (let i = Math.max(0, index + 1); i < (synced || []).length; i++) if (synced[i].line) return synced[i].line;
  return "";
};

export const hasLyrics = lyrics => !!lyrics && ((Array.isArray(lyrics.synced) && lyrics.synced.length > 0) || !!(lyrics.plain && lyrics.plain.trim()));

export const lyricsUrl = song => (song && song.queueId ? `/api/lyrics?queueId=${encodeURIComponent(song.queueId)}` : null);

export const GAP_MS = 4000;
const LAST_LINE_MS = 5000;

// What the TV shows: lines with words, plus a note for long instrumental gaps. Short empty gaps just let the last line linger.
export const tvRows = synced => {
  if (!Array.isArray(synced) || synced.length === 0) return [];
  const rows = [];
  if (synced[0].timeMs > GAP_MS) rows.push({ timeMs: 0, line: "", gap: true });
  synced.forEach((entry, i) => {
    const after = synced[i + 1];
    if (entry.line) rows.push({ timeMs: entry.timeMs, line: entry.line, gap: false });
    else if (after && after.timeMs - entry.timeMs > GAP_MS) rows.push({ timeMs: entry.timeMs, line: "", gap: true });
  });
  return rows.map((row, i) => ({ ...row, durationMs: rows[i + 1] ? rows[i + 1].timeMs - row.timeMs : LAST_LINE_MS }));
};
