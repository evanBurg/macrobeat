import { Router } from "express";
import { deezerservice, youtubemusicservice, plexservice } from "../services/index.js";
import { validAlbumId } from "../services/album-ids.js";
import { createSearchCache } from "../services/search-cache.js";
import { logger } from "../utilities/logger.js";
import { requireMember } from "./member-gate.js";

const log = logger(`search`);

const router = Router();
const cache = createSearchCache({ ttlMs: 60 * 60 * 1000 });
const MAX_FIELD = 200;
const DEFAULT_LIMIT = 12;
const MAX_LIMIT = 24;

class NotFound extends Error {}

const parseLimit = raw => {
  const limit = parseInt(raw, 10);
  return Number.isFinite(limit) && limit > 0 ? Math.min(limit, MAX_LIMIT) : DEFAULT_LIMIT;
};

const field = value => (typeof value === `string` ? value.trim().slice(0, MAX_FIELD) : ``);

// Deezer first (it has the cleanest tracklists), YouTube Music when Deezer has nothing or is down
// Albums already from Plex look there first so the missing songs come from the same files
// Only an answer gets cached: if every source failed, the page offers a retry instead of remembering nothing
const albumSources = plex => {
  const catalog = [[`deezer`, deezerservice], [`youtube music`, youtubemusicservice]];
  if (!plexservice.enabled()) return catalog;
  const own = [`plex`, plexservice];
  return plex ? [own, ...catalog] : [...catalog, own];
};

const lookup = async (wanted, plex) => {
  let failed = 0;
  const sources = albumSources(plex);
  for (const [name, source] of sources) {
    try {
      const tracks = await source.albumTracks(wanted);
      if (tracks.length) return tracks;
    } catch (err) {
      failed++;
      log.warn(`album tracks failed`, { provider: name, err });
    }
  }
  if (failed === sources.length) throw new Error(`no album source answered`);
  return [];
};

router.get(`/album-tracks`, requireMember, async (req, res) => {
  const artist = field(req.query.artist);
  const album = field(req.query.album);
  const plex = req.query.prefer === `plex`;
  if (!album) return res.status(400).json({ message: `Which album?` });
  try {
    res.json(await cache.run(`${plex ? `plex|` : ``}${artist.toLowerCase()}|${album.toLowerCase()}`, () => lookup({ artist, album }, plex)));
  } catch {
    res.status(502).json({ message: `Couldn't look up that album` });
  }
});

const sources = {
  ytmusic: youtubemusicservice,
  deezer: deezerservice,
  plex: plexservice
};

const searchCache = createSearchCache();
const detailCache = createSearchCache({ ttlMs: 60 * 60 * 1000 });

router.get(`/albums`, requireMember, async (req, res) => {
  const service = String(req.query.service ?? ``);
  const q = field(req.query.q);
  const source = Object.hasOwn(sources, service) ? sources[service] : null;
  if (!source || !q || (service === `plex` && !plexservice.enabled())) return res.json([]);
  const limit = parseLimit(req.query.limit);
  try {
    res.json(await searchCache.run(`${service}|${limit}|${q.toLowerCase()}`, () => source.searchAlbums(q, limit)));
  } catch (err) {
    log.warn(`album search failed`, { provider: service, err });
    res.status(502).json({ message: `Couldn't search albums` });
  }
});

router.get(`/albums/:service/:id`, requireMember, async (req, res) => {
  const { service, id } = req.params;
  if (!validAlbumId(service, id)) return res.status(400).json({ message: `That doesn't look like an album` });
  if (service === `plex` && !plexservice.enabled()) return res.status(404).json({ message: `Album not found` });
  try {
    const album = await detailCache.run(`${service}|${id}`, async () => {
      const found = await sources[service].albumById(id);
      if (!found) throw new NotFound();
      return found;
    });
    res.json(album);
  } catch (err) {
    if (err instanceof NotFound) return res.status(404).json({ message: `Album not found` });
    log.warn(`album lookup failed`, { provider: service, err });
    res.status(502).json({ message: `Couldn't open that album` });
  }
});

export default router;
