import { MetadataCache, PlayHistory } from "../models/index.js";
import { trackKey } from "../utilities/track.js";
import { logger } from "../utilities/logger.js";
import { matchToYouTube } from "./track-matcher.js";
import { getRelated } from "./youtube-music-service.js";

const log = logger(`queue`);

export const RECENT_MS = 2 * 3600 * 1000;
const RESOLVED_TYPES = [`spotify`, `deezer`];

export const youtubeIdOf = url => {
  try {
    const { hostname, pathname, searchParams } = new URL(url);
    if (hostname === `youtu.be`) return pathname.slice(1) || null;
    return /(^|\.)youtube\.com$/.test(hostname) ? searchParams.get(`v`) : null;
  } catch {
    return null;
  }
};

/** The YouTube video a track plays as: its own id, the cached match, or a fresh match (`remember` stores new ones). */
export const createVideoIdOf = ({ resolution = MetadataCache.getResolution, match = matchToYouTube, remember = null } = {}) => async track => {
  if (track.Type === `youtube`) return track.ID;
  if (track.Type === `url`) return youtubeIdOf(track.ID);
  const cached = resolution(track.Type, track.ID);
  if (cached) return cached;
  const id = await match({ Artist: track.Artist, Name: track.Name, Length: track.Length });
  if (id && remember) remember(track.Type, track.ID, id);
  return id;
};

export const SIMILAR_LIMIT = 20;

/**
 * Picks a song to follow the last one: YouTube Music's up-next radio, minus anything played in the
 * last two hours or already queued. `pick` resolves to a track or null; it never throws.
 */
export const createAutoplay = ({
  related = getRelated,
  recentKeys = since => PlayHistory.getKeysSince(since),
  resolution = MetadataCache.getResolution,
  match = matchToYouTube,
  now = Date.now
} = {}) => {
  // Spotify, Deezer and url tracks are compared by the YouTube video they play as
  const canon = key => {
    const [type, ...rest] = key.split(`:`);
    const id = rest.join(`:`);
    if (RESOLVED_TYPES.includes(type)) {
      const resolved = resolution(type, id);
      return resolved ? `youtube:${resolved}` : key;
    }
    return type === `url` && youtubeIdOf(id) ? `youtube:${youtubeIdOf(id)}` : key;
  };

  const videoIdOf = createVideoIdOf({ resolution, match });

  const toTrack = song => ({
    ID: song.videoId,
    Type: `youtube`,
    Name: song.title,
    Artist: song.artists.join(`, `) || `Unknown`,
    Album: song.album || `Unknown`,
    Image: song.image || `https://i.ytimg.com/vi/${song.videoId}/hqdefault.jpg`,
    Length: song.durationS
  });

  const pick = async ({ last, queued = [] }) => {
    try {
      const seed = await videoIdOf(last);
      if (!seed) return null;
      const blocked = new Set(
        [...recentKeys(now() - RECENT_MS), ...queued.map(trackKey), trackKey(last), `youtube:${seed}`].map(canon)
      );
      const song = (await related(seed)).find(candidate => candidate.title && !blocked.has(`youtube:${candidate.videoId}`));
      return song ? { ...toTrack(song), autoplay: true } : null;
    } catch (err) {
      log.warn(`autoplay couldn't pick a song`, { err });
      return null;
    }
  };

  // Songs like `track`, as plain tracks. Throws when YouTube can't be reached, so the caller can say so.
  const similar = async (track, limit = SIMILAR_LIMIT) => {
    const seed = await videoIdOf(track);
    if (!seed) return [];
    const seen = new Set([seed]);
    return (await related(seed))
      .filter(song => song.title && !seen.has(song.videoId) && seen.add(song.videoId))
      .slice(0, limit)
      .map(toTrack);
  };

  return { pick, similar };
};
