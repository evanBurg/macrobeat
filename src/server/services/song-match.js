import { diceCoefficient } from "../utilities/util.js";

const WEIGHTS = { title: 1, artist: 0.85, album: 0.8 };
// Where a song was found still counts a little: Plex's own title matches come first on near ties
const POSITION_WEIGHT = 0.15;

export const normalize = text =>
  String(text ?? ``)
    .toLowerCase()
    .normalize(`NFD`)
    .replace(/[̀-ͯ]/g, ``)
    .replace(/[^a-z0-9]+/g, ` `)
    .trim();

const fieldScore = (query, value) => {
  const field = normalize(value);
  if (!field) return 0;
  if (field === query) return 1;
  // A title that only contains the words ("Fancy (feat. Charli XCX)") loses to the artist itself
  if (` ${field} `.includes(` ${query} `)) return 0.75;
  return diceCoefficient(query, field) * 0.8;
};

// How well a song matches what was typed, 0..1: the best of title, artist or album, plus how many typed words show up anywhere
export const matchScore = (query, track) => {
  const q = normalize(query);
  if (!q) return 0;
  const best = Math.max(...Object.entries(WEIGHTS).map(([field, weight]) => fieldScore(q, track[field]) * weight));
  const words = normalize(`${track.title} ${track.artist} ${track.album}`).split(` `);
  const typed = q.split(` `);
  const covered = typed.filter(word => words.some(w => w.startsWith(word))).length / typed.length;
  return best * 0.6 + covered * 0.4;
};

// Best match first, nudged by where the platform put each song; equal scores keep their order
export const rankByMatch = (query, tracks) =>
  tracks
    .map((track, index) => ({ track, index, score: matchScore(query, track) + (1 - index / tracks.length) * POSITION_WEIGHT }))
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .map(entry => entry.track);
