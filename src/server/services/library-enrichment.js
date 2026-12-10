import { Song } from "../models/index.js";
import { diceCoefficient, log } from "../utilities/util.js";
import * as spotifyservice from "./spotify-service.js";

const seen = new Set();

// Better album art for YouTube songs, from the closest Spotify title match
const findAlbumArt = async song => {
  if (song.source !== `youtube` || !spotifyservice.isLoggedIn()) return {};
  const tracks = await spotifyservice.search(song.title);
  let best = null;
  let bestScore = 0;
  tracks.forEach(track => {
    const score = diceCoefficient(song.title, track.title);
    if (score > bestScore) {
      best = track;
      bestScore = score;
    }
  });
  return best ? { album: best.album, image: best.image } : {};
};

const findArtistImage = async song => {
  if (!song.artist || song.artist === `Unknown`) return {};
  const artistImage = await spotifyservice.attemptFindArtistImage(song.artist);
  return artistImage ? { artistImage } : {};
};

/** Runs after the song is saved. Looks are cache-first and each song is only tried once. */
export const enrichSong = async (song, onChange) => {
  const key = `${song.source}:${song.id}`;
  if (seen.has(key)) return;
  seen.add(key);
  try {
    const found = { ...(await findAlbumArt(song)), ...(await findArtistImage(song)) };
    const changed = Object.keys(found).some(field => found[field] && found[field] !== song[field]);
    if (!changed) return;
    Song.enrich(song.id, song.source, found);
    onChange();
  } catch (e) {
    seen.delete(key);
    log(`library enrichment failed: ${e.message}`);
  }
};
