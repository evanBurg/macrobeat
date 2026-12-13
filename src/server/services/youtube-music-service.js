import { Innertube, Log } from "youtubei.js";
import { createRequestGate } from "../utilities/request-gate.js";
import { diceCoefficient } from "../utilities/util.js";
import { pickAlbum } from "./album-match.js";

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

// The sharpest thumbnail on offer: Google image links take their size in the URL, video stills come in several sizes.
// Up-next lists them largest first, so `at(-1)` was the small one.
export const largeArtwork = (thumbnails, videoId) => {
  const list = Array.isArray(thumbnails) ? thumbnails.filter(t => t && typeof t.url === `string`) : [];
  const google = list.find(t => /googleusercontent\.com|ggpht\.com/.test(t.url));
  if (google) {
    const { url } = google;
    return /=w\d+-h\d+/.test(url) ? url.replace(/=w\d+-h\d+/, `=w544-h544`) : `${url.replace(/=[^/]*$/, ``)}=w544-h544`;
  }
  const widest = list.reduce((best, t) => ((t.width ?? 0) > (best?.width ?? -1) ? t : best), null);
  if (widest) return widest.url;
  return videoId ? `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg` : null;
};

const toRelated = item => ({
  videoId: item.video_id,
  title: item.title?.toString() ?? ``,
  artists: (item.artists ?? []).map(a => a.name),
  album: item.album?.name ?? null,
  durationS: item.duration?.seconds ?? 0,
  image: largeArtwork(item.thumbnail, item.video_id)
});

/** YouTube Music's up-next radio for a video, seed song included. */
export const getRelated = async videoId => {
  const yt = await getClient();
  const panel = await gate.run(() => yt.music.getUpNext(videoId));
  return (panel.contents ?? []).filter(item => item.video_id).map(toRelated);
};

export const getInnertube = getClient;

export const formatSong = item => ({
  id: item.id,
  title: item.title?.toString() ?? ``,
  artist: (item.artists ?? []).map(a => a.name).join(`, `) || `Unknown`,
  album: item.album?.name ?? ``,
  image: largeArtwork(item.thumbnail?.contents, item.id),
  lengthS: item.duration?.seconds ?? 0,
  source: `youtube`
});

const SEARCH_PAGES = 3;

/** Songs only, with clean title, artist, album and length. Plays through YouTube like any other video. */
export const search = async (query, limit = 30) => {
  const yt = await getClient();
  let page = await gate.run(() => yt.music.search(query, { type: `song` }));
  const songs = [];
  for (let n = 1; ; n++) {
    (page.contents?.[0]?.contents ?? page.contents?.contents ?? []).forEach(item => item.id && songs.push(formatSong(item)));
    if (songs.length >= limit || n >= SEARCH_PAGES || !page.has_continuation) break;
    const current = page;
    page = await gate.run(() => current.getContinuation());
  }
  return songs.slice(0, limit);
};

const albumCandidate = item => ({
  id: item.id,
  title: item.title?.toString() ?? ``,
  artist: item.artists?.[0]?.name ?? item.author?.name ?? ``,
  year: item.year
});

/** Every track on the best matching YouTube Music album, shaped like search results (empty when there is no match). */
export const albumTracks = async ({ artist, album }) => {
  const yt = await getClient();
  const found = await gate.run(() => yt.music.search(`${artist} ${album}`, { type: `album` }));
  const candidates = (found.contents?.[0]?.contents ?? []).filter(item => item.id).map(albumCandidate);
  const match = pickAlbum(candidates, { artist, album });
  if (!match) return [];
  const page = await gate.run(() => yt.music.getAlbum(match.id));
  const image = largeArtwork(page.header?.thumbnails ?? page.background?.contents);
  return (page.contents ?? [])
    .filter(item => item.id)
    .map(item => ({
      id: item.id,
      title: item.title?.toString() ?? ``,
      artist: (item.artists ?? []).map(a => a.name).join(`, `) || match.artist || artist,
      album: match.title,
      image,
      lengthS: item.duration?.seconds ?? 0,
      source: `youtube`
    }));
};

const yearNumber = year => (/^\d{4}$/.test(String(year ?? ``)) ? Number(year) : null);

export const toAlbumCard = item => ({
  id: item.id,
  title: item.title?.toString() ?? ``,
  artist: item.artists?.[0]?.name ?? item.author?.name ?? ``,
  image: largeArtwork(item.thumbnail?.contents),
  year: yearNumber(item.year),
  count: null,
  source: `ytmusic`
});

export const searchAlbums = async (query, limit = 12) => {
  const q = query.trim();
  if (!q) return [];
  const yt = await getClient();
  const found = await gate.run(() => yt.music.search(q, { type: `album` }));
  return (found.contents?.[0]?.contents ?? []).filter(item => item.id).slice(0, limit).map(toAlbumCard);
};

// Older pages carry the artist as header.author, newer ones as the first strapline
export const albumHeader = page => {
  const header = page.header ?? {};
  return {
    title: header.title?.toString() ?? ``,
    artist: header.author?.name ?? header.strapline_text_one?.toString() ?? ``,
    image: largeArtwork(header.thumbnails ?? header.thumbnail?.contents ?? page.background?.contents)
  };
};

/** One YouTube Music album with its tracks, every track carrying the album's own title (null when it has no tracks). */
export const albumById = async id => {
  const yt = await getClient();
  const page = await gate.run(() => yt.music.getAlbum(id));
  const { title, artist, image } = albumHeader(page);
  const tracks = (page.contents ?? [])
    .filter(item => item.id)
    .map(item => ({
      id: item.id,
      title: item.title?.toString() ?? ``,
      artist: (item.artists ?? []).map(a => a.name).join(`, `) || artist || `Unknown`,
      album: title,
      image,
      lengthS: item.duration?.seconds ?? 0,
      source: `youtube`
    }));
  return tracks.length ? { id, title, artist, image, tracks } : null;
};
