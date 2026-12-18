import { Router } from "express";
import { createAutoplay } from "../services/autoplay.js";
import { cleanTrack } from "../utilities/track.js";
import { logger } from "../utilities/logger.js";
import { requireMember } from "./member-gate.js";

const log = logger(`search`);

const router = Router();
const autoplay = createAutoplay();

// Same fields the search route sends, so the client can wrap each one in a Song
const toResult = track => ({
  id: track.ID,
  title: track.Name,
  artist: track.Artist,
  album: track.Album,
  image: track.Image,
  lengthS: track.Length,
  source: track.Type
});

router.post(`/similar`, requireMember, async (req, res) => {
  const track = cleanTrack(req.body?.track);
  if (!track) return res.status(400).json({ message: `That isn't a song` });
  try {
    res.json((await autoplay.similar(track)).map(toResult));
  } catch (err) {
    log.warn(`similar songs failed`, { type: track.Type, id: track.ID, err });
    res.status(502).json({ message: `YouTube Music didn't answer` });
  }
});

export default router;
