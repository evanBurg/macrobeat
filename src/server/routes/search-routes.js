import { Router } from "express";
import { util } from "../utilities/index.js";
import { logger } from "../utilities/logger.js";
import { deezerservice, youtubeservice, youtubemusicservice, soundcloudservice, plexservice } from "../services/index.js";
import { createSearchCache, parseLimit } from "../services/search-cache.js";

const log = logger(`search`);

const router = Router();
const PROVIDER_TIMEOUT_MS = 10000;
const cache = createSearchCache();

const parseServices = raw => {
  if (!raw) return [`youtube`];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [String(parsed)];
  } catch {
    return String(raw).split(`,`);
  }
};

// A slow provider (yt-dlp scraping, say) gives up instead of holding the response back
const withTimeout = promise =>
  new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`timed out after ${PROVIDER_TIMEOUT_MS / 1000}s`)), PROVIDER_TIMEOUT_MS);
    promise.then(resolve, reject).finally(() => clearTimeout(timer));
  });

router.get(`/:searchQuery`, async (req, res) => {
  const searchQuery = req.params.searchQuery.trim();
  const selectedServices = parseServices(req.query.services);
  if (!searchQuery) return res.send([]);
  const limit = parseLimit(req.query.limit);

  // Deezer keeps its own cache; the rest would hit the network on every repeat
  const remembered = (name, search) => () => cache.run(`${name}:${limit}:${searchQuery.toLowerCase()}`, () => search(searchQuery, limit));
  const providers = {
    youtube: remembered(`youtube`, youtubeservice.search),
    ytmusic: remembered(`ytmusic`, youtubemusicservice.search),
    soundcloud: remembered(`soundcloud`, soundcloudservice.search),
    deezer: () => deezerservice.search(searchQuery, limit)
  };
  if (plexservice.enabled()) providers.plex = remembered(`plex`, plexservice.search);
  const enabled = selectedServices.filter(name => providers[name]);

  // One failing provider shouldn't take the whole search down.
  const started = Date.now();
  const timings = {};
  const timed = name => {
    const t = Date.now();
    return withTimeout(providers[name]()).finally(() => (timings[name] = Date.now() - t));
  };
  const settled = await Promise.allSettled(enabled.map(timed));
  const results = [];
  settled.forEach((outcome, i) => {
    const name = enabled[i];
    if (outcome.status === `fulfilled`) results.push(outcome.value);
    else if (outcome.reason?.name === `CooldownError`) log.debug(`provider cooling down`, { provider: name });
    else log.warn(`provider failed`, { provider: name, ms: timings[name], err: outcome.reason });
  });
  const merged = util.mergeResults(results);
  log.debug(`search`, { query: searchQuery, results: merged.length, ms: Date.now() - started, ...Object.fromEntries(Object.entries(timings).map(([k, v]) => [`${k}Ms`, v])) });
  res.send(merged);
});

export default router;
