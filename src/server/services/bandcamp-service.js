import bandcamp from "bandcamp-scraper";
import { QUERY_LIMIT } from "../utilities/config.js";

const MAX_PAGE = parseInt(process.env.BANDCAMP_MAX_PAGE, 10) || 5;

const searchPage = (query, page) =>
  new Promise((resolve, reject) => {
    bandcamp.search({ query, page }, (err, results) => (err ? reject(err) : resolve(results)));
  });

export const search = async query => {
  const tracks = [];
  for (let page = 1; page <= MAX_PAGE && tracks.length < QUERY_LIMIT; page++) {
    const results = await searchPage(query, page);
    if (!results.length) break;
    tracks.push(...results.filter(r => r.type === `track`));
  }
  return tracks.slice(0, QUERY_LIMIT).map(t => ({
    id: t.url,
    title: t.name,
    artist: t.artist,
    album: t.album,
    image: t.imageUrl,
    lengthS: t.seconds || 0,
    source: `bandcamp`
  }));
};
