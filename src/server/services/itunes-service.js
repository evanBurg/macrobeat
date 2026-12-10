import { MetadataCache } from "../models/index.js";
import { SEARCH_TTL } from "../utilities/config.js";
import { createRequestGate } from "../utilities/request-gate.js";

const SEARCH_URL = `https://itunes.apple.com/search`;

// About 20 requests per minute, so this is only a fallback for artwork
const gate = createRequestGate({ name: `itunes`, concurrency: 1, minIntervalMs: 3000 });

const square = url => url?.replace(/\/\d+x\d+bb\./, `/1000x1000bb.`);

export const findTracks = async term => {
  const key = `itunes:search:${term.toLowerCase()}`;
  let body = MetadataCache.get(key);
  if (!body) {
    body = await gate.dedupe(key, async () => {
      const found = await gate.json(`${SEARCH_URL}?${new URLSearchParams({ term, entity: `song`, limit: `5` })}`);
      const tracks = (found.results ?? []).map(track => ({
        id: String(track.trackId),
        title: track.trackName,
        artist: track.artistName,
        album: track.collectionName,
        image: square(track.artworkUrl100),
        lengthS: Math.round((track.trackTimeMillis || 0) / 1000)
      }));
      MetadataCache.put(key, { tracks }, SEARCH_TTL);
      return { tracks };
    });
  }
  return body.tracks.map(track => ({ ...track, source: `itunes` }));
};
