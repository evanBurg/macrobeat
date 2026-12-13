import { Readable } from "node:stream";
import { Router } from "express";
import { plexservice } from "../services/index.js";

const router = Router();

router.get(`/plex/art`, async (req, res) => {
  const artPath = req.query.path;
  if (!plexservice.enabled() || !plexservice.isArtPath(artPath)) return res.status(404).end();
  try {
    const art = await plexservice.fetchArt(artPath);
    res.set(`Content-Type`, art.headers.get(`content-type`) || `image/jpeg`);
    res.set(`Cache-Control`, `private, max-age=86400`);
    Readable.fromWeb(art.body).on(`error`, () => res.destroy()).pipe(res);
  } catch {
    res.status(404).end();
  }
});

export default router;
