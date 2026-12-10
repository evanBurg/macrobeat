import { Router } from "express";
import { settings, lyrics } from "../services/index.js";

export default ({ findTrack }) => {
  const router = Router();

  router.get(`/lyrics`, async (req, res) => {
    const none = { synced: null, plain: null, source: `lrclib` };
    if (!settings.get(`lyrics`)) return res.json({ ...none, enabled: false });
    const { queueId, artist, title, album, duration } = req.query;
    const track = queueId ? findTrack(String(queueId)) : title ? { Artist: artist, Name: String(title), Album: album, Length: Number(duration) || 0 } : null;
    if (!track) return res.status(404).json({ error: `Unknown song` });
    try {
      res.set(`Cache-Control`, `no-cache`).json({ ...(await lyrics.lyricsForTrack(track)), enabled: true });
    } catch {
      res.status(502).json({ error: `Couldn't reach the lyrics service` });
    }
  });

  return router;
};
