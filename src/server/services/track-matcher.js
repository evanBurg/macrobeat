import yts from "yt-search";
import { SpotifyCache } from "../models/index.js";
import { diceCoefficient, log } from "../utilities/util.js";

const EXACT_SECONDS = 5;
const MAX_SECONDS = 30;
const DURATION_WEIGHT = 0.4;
const PENALTY = 0.5;
const MIN_SCORE = 0.45;
const UNWANTED = /\b(live|cover|remix|karaoke|reaction)\b/i;

const durationBonus = (wanted, actual) => {
  if (!wanted || !actual) return 0;
  const diff = Math.abs(wanted - actual);
  if (diff <= EXACT_SECONDS) return DURATION_WEIGHT;
  if (diff >= MAX_SECONDS) return 0;
  return (DURATION_WEIGHT * (MAX_SECONDS - diff)) / (MAX_SECONDS - EXACT_SECONDS);
};

export const scoreCandidate = (track, video) => {
  const similarity = Math.max(
    diceCoefficient(video.title, `${track.Artist} ${track.Name}`),
    diceCoefficient(video.title, track.Name)
  );
  const penalty = UNWANTED.test(video.title) && !UNWANTED.test(track.Name) ? PENALTY : 0;
  return similarity + durationBonus(track.Length, video.seconds) - penalty;
};

export const resolveToYouTube = async track => {
  let id = SpotifyCache.getResolution(track.ID);
  if (!id) {
    const { videos } = await yts(`${track.Artist} - ${track.Name}`);
    const best = videos
      .map(video => ({ video, score: scoreCandidate(track, video) }))
      .sort((a, b) => b.score - a.score)[0];
    if (!best || best.score < MIN_SCORE) return null;
    id = best.video.videoId;
    SpotifyCache.setResolution(track.ID, id);
    log(`matched ${track.Artist} - ${track.Name} to youtube:${id}`);
  }
  return `https://www.youtube.com/watch?v=${id}`;
};
