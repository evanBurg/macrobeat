import { Router } from "express";
import { util } from "../utilities/index.js";
import { spotifyservice, deezerservice, youtubeservice, bandcampservice, soundcloudservice } from "../services/index.js";

const router = Router();
const PROVIDER_TIMEOUT_MS = 8000;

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

  const providers = {
    youtube: () => youtubeservice.search(searchQuery),
    bandcamp: () => bandcampservice.search(searchQuery),
    soundcloud: () => soundcloudservice.search(searchQuery),
    deezer: () => deezerservice.search(searchQuery),
    spotify: () => spotifyservice.search(searchQuery)
  };
  const enabled = selectedServices.filter(
    name => providers[name] && (name !== `spotify` || spotifyservice.status().on)
  );

  // One failing provider shouldn't take the whole search down.
  const settled = await Promise.allSettled(enabled.map(name => withTimeout(providers[name]())));
  const results = [];
  settled.forEach((outcome, i) => {
    if (outcome.status === `fulfilled`) results.push(outcome.value);
    else if (outcome.reason?.name !== `CooldownError`) util.log(`search via ${enabled[i]} failed: ${outcome.reason?.message ?? outcome.reason}`);
  });
  res.send(util.mergeResults(results));
});

export default router;
