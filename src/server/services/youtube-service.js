import { QUERY_LIMIT } from "../utilities/config.js";
import { getInnertube } from "./youtube-music-service.js";

const MAX_SECONDS = 20 * 60;
const SEARCH_PAGES = 3;

// Live streams, hour-long mixes and full albums aren't what anyone means by a song
export const isSong = ({ seconds, live }) => !live && seconds > 0 && seconds <= MAX_SECONDS;

export const formatVideo = video => ({
  id: video.id,
  title: video.title?.toString() ?? ``,
  artist: video.author?.name || `Unknown`,
  image: video.thumbnails?.[0]?.url || `https://i.ytimg.com/vi/${video.id}/hqdefault.jpg`,
  lengthS: video.duration?.seconds || 0,
  source: `youtube`
});

const songsOn = page =>
  (page.results ?? []).filter(item => item.type === `Video` && item.id && isSong({ seconds: item.duration?.seconds, live: item.is_live }));

export const search = async (query, limit = QUERY_LIMIT) => {
  const yt = await getInnertube();
  let page = await yt.search(query, { type: `video` });
  const found = songsOn(page);
  for (let n = 1; found.length < limit && n < SEARCH_PAGES && page.has_continuation; n++) {
    page = await page.getContinuation();
    found.push(...songsOn(page));
  }
  return found.slice(0, limit).map(formatVideo);
};
