import { MetadataCache, PlayHistory } from "../models/index.js";
import { trackKey } from "../utilities/track.js";
import { log } from "../utilities/util.js";
import { matchToYouTube } from "./track-matcher.js";
import { getRelated } from "./youtube-music-service.js";

export const RECENT_MS = 2 * 3600 * 1000;
const RESOLVED_TYPES = [`spotify`, `deezer`];

const youtubeIdOf = url => {
  try {
    const { hostname, pathname, searchParams } = new URL(url);
    if (hostname === `youtu.be`) return pathname.slice(1) || null;
    return /(^|\.)youtube\.com$/.test(hostname) ? searchParams.get(`v`) : null;
  } catch {
    return null;
  }
};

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

  const videoIdOf = async track => {
    if (track.Type === `youtube`) return track.ID;
    if (track.Type === `url`) return youtubeIdOf(track.ID);
    return resolution(track.Type, track.ID) ?? (await match({ Artist: track.Artist, Name: track.Name, Length: track.Length }));
  };

  const toTrack = song => ({
    ID: song.videoId,
    Type: `youtube`,
    Name: song.title,
    Artist: song.artists.join(`, `) || `Unknown`,
    Album: song.album || `Unknown`,
    Image: song.image || `https://i.ytimg.com/vi/${song.videoId}/hqdefault.jpg`,
    Length: song.durationS,
    autoplay: true
  });

  const pick = async ({ last, queued = [] }) => {
    try {
      const seed = await videoIdOf(last);
      if (!seed) return null;
      const blocked = new Set(
        [...recentKeys(now() - RECENT_MS), ...queued.map(trackKey), trackKey(last), `youtube:${seed}`].map(canon)
      );
      const song = (await related(seed)).find(candidate => candidate.title && !blocked.has(`youtube:${candidate.videoId}`));
      return song ? toTrack(song) : null;
    } catch (err) {
      log(`autoplay couldn't pick a song: ${err.message}`);
      return null;
    }
  };

  return { pick };
};
