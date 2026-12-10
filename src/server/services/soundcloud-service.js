import { QUERY_LIMIT } from "../utilities/config.js";
import { searchFlat } from "./ytdlp.js";

const pickArtwork = thumbs => {
  if (!Array.isArray(thumbs) || !thumbs.length) return undefined;
  return (thumbs.find(t => t.id === `t500x500`) || thumbs.find(t => t.id === `t300x300`) || thumbs[thumbs.length - 1]).url;
};

export const search = async query => {
  const limit = Math.min(QUERY_LIMIT, 10);
  const res = await searchFlat(`scsearch${limit}:${query}`);
  return (res.entries || [])
    .filter(e => e && (e.webpage_url || e.url))
    .map(e => ({
      id: e.webpage_url || e.url,
      title: e.title,
      artist: e.uploader || e.artists?.[0] || `Unknown`,
      image: pickArtwork(e.thumbnails),
      lengthS: Math.round(e.duration || 0),
      source: `soundcloud`
    }));
};

// Searched through yt-dlp, so no API credentials are needed.
export const isLoggedIn = () => true;
