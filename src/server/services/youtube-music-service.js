import { Innertube, Log } from "youtubei.js";
import { createRequestGate } from "../utilities/request-gate.js";
import { diceCoefficient } from "../utilities/util.js";

const EXACT_SECONDS = 3;
const MAX_SECONDS = 15;
const DURATION_WEIGHT = 0.4;
const PENALTY = 0.5;
const MIN_TITLE = 0.6;
const MIN_SCORE = 0.7;
const UNWANTED = /\b(live|cover|remix|karaoke|slowed|sped up|reverb|instrumental|acoustic)\b/i;

const gate = createRequestGate({ name: `youtube music`, concurrency: 2, minIntervalMs: 250 });

let client = null;

const getClient = () => {
  Log.setLevel(Log.Level.NONE);
  client ??= Innertube.create({ retrieve_player: false, generate_session_locally: true }).catch(err => {
    client = null;
    throw err;
  });
  return client;
};

const durationBonus = (wanted, actual) => {
  if (!wanted || !actual) return 0;
  const diff = Math.abs(wanted - actual);
  if (diff <= EXACT_SECONDS) return DURATION_WEIGHT;
  if (diff >= MAX_SECONDS) return 0;
  return (DURATION_WEIGHT * (MAX_SECONDS - diff)) / (MAX_SECONDS - EXACT_SECONDS) / 2;
};

const artistSimilarity = (wanted, artists) => {
  if (!wanted || !artists.length) return 0;
  const joined = artists.join(` `);
  return Math.max(diceCoefficient(wanted, joined), ...artists.map(name => diceCoefficient(wanted, name)));
};

/** Scores a YouTube Music song against what we're after; `titleSimilarity` below MIN_TITLE never wins. */
export const scoreSong = ({ artist, title, durationS }, song) => {
  const titleSimilarity = diceCoefficient(song.title, title);
  const artistScore = artist ? artistSimilarity(artist, song.artists) : 0.5;
  const penalty = UNWANTED.test(song.title) && !UNWANTED.test(title) ? PENALTY : 0;
  const score = titleSimilarity * 0.6 + artistScore * 0.4 + durationBonus(durationS, song.durationS) - penalty;
  return { score, titleSimilarity };
};

const toSong = item => ({
  videoId: item.id,
  title: item.title?.toString() ?? ``,
  artists: (item.artists ?? []).map(a => a.name),
  durationS: item.duration?.seconds ?? 0
});

const searchSongs = async query => {
  const yt = await getClient();
  const results = await gate.run(() => yt.music.search(query, { type: `song` }));
  return (results.contents?.[0]?.contents ?? []).filter(item => item.id).map(toSong);
};

/** Best matching official audio upload on YouTube Music, as a videoId (or null). */
export const findSong = async ({ artist, title, durationS, exclude = [] }) => {
  const wanted = { artist, title, durationS };
  const songs = await searchSongs(`${artist ?? ``} ${title}`.trim());
  const best = songs
    .filter(song => !exclude.includes(song.videoId))
    .map(song => ({ song, ...scoreSong(wanted, song) }))
    .filter(entry => entry.titleSimilarity >= MIN_TITLE)
    .sort((a, b) => b.score - a.score)[0];
  return best && best.score >= MIN_SCORE ? best.song.videoId : null;
};

const toRelated = item => ({
  videoId: item.video_id,
  title: item.title?.toString() ?? ``,
  artists: (item.artists ?? []).map(a => a.name),
  album: item.album?.name ?? null,
  durationS: item.duration?.seconds ?? 0,
  image: item.thumbnail?.at(-1)?.url ?? null
});

/** YouTube Music's up-next radio for a video, seed song included. */
export const getRelated = async videoId => {
  const yt = await getClient();
  const panel = await gate.run(() => yt.music.getUpNext(videoId));
  return (panel.contents ?? []).filter(item => item.video_id).map(toRelated);
};
