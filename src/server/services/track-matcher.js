import { MetadataCache } from "../models/index.js";
import { diceCoefficient } from "../utilities/util.js";
import { logger } from "../utilities/logger.js";
import * as youtubemusicservice from "./youtube-music-service.js";
import * as youtubeservice from "./youtube-service.js";

const log = logger(`search`);

const FALLBACK_RESULTS = 20;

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

const searchYouTube = async (track, exclude) => {
  const results = await youtubeservice.search(`${track.Artist} - ${track.Name}`, FALLBACK_RESULTS);
  const best = results
    .map(result => ({ videoId: result.id, title: result.title, seconds: result.lengthS }))
    .filter(video => !exclude.includes(video.videoId))
    .map(video => ({ video, score: scoreCandidate(track, video) }))
    .sort((a, b) => b.score - a.score)[0];
  return best && best.score >= MIN_SCORE ? best.video.videoId : null;
};

const searchYouTubeMusic = async (track, exclude) => {
  try {
    return await youtubemusicservice.findSong({ artist: track.Artist, title: track.Name, durationS: track.Length, exclude });
  } catch (e) {
    log.warn(`youtube music match failed, trying youtube`, { err: e });
    return null;
  }
};

/** Best YouTube video for a generic `{ Artist, Name, Length }`: YouTube Music first, then plain YouTube. */
export const matchToYouTube = async (track, exclude = []) =>
  (await searchYouTubeMusic(track, exclude)) ?? (await searchYouTube(track, exclude));

/** Playable YouTube URL for any non-YouTube catalog track (`Type` + `ID`), remembering the match. */
export const resolveToYouTube = async track => {
  let id = MetadataCache.getResolution(track.Type, track.ID);
  if (!id) {
    id = await matchToYouTube(track);
    if (!id) return null;
    MetadataCache.setResolution(track.Type, track.ID, id);
    log.info(`matched to youtube`, { song: `${track.Artist} - ${track.Name}`, from: track.Type, id });
  }
  return `https://www.youtube.com/watch?v=${id}`;
};

/** Another match after the download of `failedUrl` didn't work out (some uploads have no downloadable audio). */
export const rematchToYouTube = async (track, failedUrl) => {
  const failed = new URL(failedUrl).searchParams.get(`v`);
  const id = await matchToYouTube(track, [failed]);
  if (!id) return null;
  MetadataCache.setResolution(track.Type, track.ID, id);
  log.info(`rematched to youtube`, { song: `${track.Artist} - ${track.Name}`, from: track.Type, id });
  return `https://www.youtube.com/watch?v=${id}`;
};
