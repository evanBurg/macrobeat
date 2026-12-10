import yts from "yt-search";
import { QUERY_LIMIT } from "../utilities/config.js";

export const search = async query => {
  const { videos } = await yts(query);
  return videos.slice(0, QUERY_LIMIT).map(v => ({
    id: v.videoId,
    title: v.title,
    artist: v.author?.name || `Unknown`,
    image: v.image || v.thumbnail || `https://i.ytimg.com/vi/${v.videoId}/hqdefault.jpg`,
    lengthS: v.seconds || 0,
    source: `youtube`
  }));
};
