export const SORTS = [
  { value: "relevance", label: "Best match" },
  { value: "popular", label: "Most popular" },
  { value: "title", label: "Title" },
  { value: "artist", label: "Artist" },
  { value: "shortest", label: "Shortest" },
  { value: "longest", label: "Longest" }
];

const text = (a, b) => String(a).localeCompare(String(b), undefined, { sensitivity: "base", numeric: true });
const known = value => (value && value !== "Unknown" ? value : "￿");

const comparers = {
  popular: (a, b) => (b.rank || 0) - (a.rank || 0),
  title: (a, b) => text(a.song.Name, b.song.Name),
  artist: (a, b) => text(known(a.song.Artist), known(b.song.Artist)),
  shortest: (a, b) => (a.song.Length || Infinity) - (b.song.Length || Infinity),
  longest: (a, b) => (b.song.Length || 0) - (a.song.Length || 0)
};

// Only Deezer reports popularity; other platforms don't offer that sort
export const sortsFor = entries => SORTS.filter(s => s.value !== "popular" || entries.some(e => e.rank > 0));

/** Entries are { song, rank }. Ties keep the platform's own relevance order. */
export const sortResults = (entries, mode) => {
  const compare = comparers[mode];
  if (!compare) return entries;
  return entries
    .map((entry, index) => ({ entry, index }))
    .sort((a, b) => compare(a.entry, b.entry) || a.index - b.index)
    .map(({ entry }) => entry);
};
