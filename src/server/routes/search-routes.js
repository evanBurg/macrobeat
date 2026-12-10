import { Router } from "express";
import { util } from "../utilities/index.js";
import { spotifyservice, youtubeservice, bandcampservice, soundcloudservice } from "../services/index.js";

const router = Router();

const parseServices = raw => {
  if (!raw) return [`youtube`];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [String(parsed)];
  } catch {
    return String(raw).split(`,`);
  }
};

router.get(`/:searchQuery`, async (req, res) => {
  const searchQuery = req.params.searchQuery.trim();
  const selectedServices = parseServices(req.query.services);
  if (!searchQuery) return res.send([]);

  const providers = {
    youtube: () => youtubeservice.search(searchQuery),
    bandcamp: () => bandcampservice.search(searchQuery),
    soundcloud: () => soundcloudservice.search(searchQuery),
    spotify: () => spotifyservice.search(searchQuery)
  };
  const enabled = selectedServices.filter(
    name => providers[name] && (name !== `spotify` || spotifyservice.isLoggedIn())
  );

  // One failing provider shouldn't take the whole search down.
  const settled = await Promise.allSettled(enabled.map(name => providers[name]()));
  const results = [];
  settled.forEach((outcome, i) => {
    if (outcome.status === `fulfilled`) results.push(outcome.value);
    else util.log(`search via ${enabled[i]} failed: ${outcome.reason?.message ?? outcome.reason}`);
  });
  res.send(util.mergeResults(results));
});

export default router;
