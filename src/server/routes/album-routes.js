import { Router } from "express";
import { deezerservice, youtubemusicservice } from "../services/index.js";
import { createSearchCache } from "../services/search-cache.js";
import { log } from "../utilities/util.js";
import { requireMember } from "./member-gate.js";

const router = Router();
const cache = createSearchCache({ ttlMs: 60 * 60 * 1000 });
const MAX_FIELD = 200;

const field = value => (typeof value === `string` ? value.trim().slice(0, MAX_FIELD) : ``);

// Deezer first (it has the cleanest tracklists), YouTube Music when Deezer has nothing or is down
// Only an answer gets cached: if every source failed, the page offers a retry instead of remembering nothing
const lookup = async wanted => {
  let failed = 0;
  const sources = [[`deezer`, deezerservice], [`youtube music`, youtubemusicservice]];
  for (const [name, source] of sources) {
    try {
      const tracks = await source.albumTracks(wanted);
      if (tracks.length) return tracks;
    } catch (err) {
      failed++;
      log(`album tracks via ${name} failed: ${err.message}`);
    }
  }
  if (failed === sources.length) throw new Error(`no album source answered`);
  return [];
};

router.get(`/album-tracks`, requireMember, async (req, res) => {
  const artist = field(req.query.artist);
  const album = field(req.query.album);
  if (!album) return res.status(400).json({ message: `Which album?` });
  try {
    res.json(await cache.run(`${artist.toLowerCase()}|${album.toLowerCase()}`, () => lookup({ artist, album })));
  } catch {
    res.status(502).json({ message: `Couldn't look up that album` });
  }
});

export default router;
