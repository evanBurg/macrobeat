import { diceCoefficient } from "../utilities/util.js";

const MIN_TITLE = 0.75;
const MIN_ARTIST = 0.5;
const NOT_ORIGINAL = /\b(remix(es)?|ep|single|live|deluxe|compilation|greatest hits|karaoke|tribute)\b/i;

// Artist tags are messy ("A, B", "A feat. B"), so a name contained in the other still counts
const artistScore = (wanted, found) => {
  if (!wanted || !found) return 0.5;
  const [a, b] = [wanted, found].map(name => String(name).toLowerCase());
  if (a.includes(b) || b.includes(a)) return 1;
  return diceCoefficient(a, b);
};

/** The catalog album that best matches a library album's title and artist, or null when nothing is close. */
export const pickAlbum = (candidates, { artist, album }) => {
  const best = candidates
    .map(candidate => {
      const title = diceCoefficient(candidate.title, album);
      const by = artistScore(artist, candidate.artist);
      const penalty = NOT_ORIGINAL.test(candidate.title) && !NOT_ORIGINAL.test(album) ? 0.3 : 0;
      return { candidate, title, by, score: title * 0.7 + by * 0.3 - penalty };
    })
    .filter(entry => entry.title >= MIN_TITLE && entry.by >= MIN_ARTIST)
    .sort((a, b) => b.score - a.score)[0];
  return best ? best.candidate : null;
};
