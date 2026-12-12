import { Router } from "express";

export default party => {
  const router = Router();
  router.get(`/party`, async (req, res) => {
    try {
      res.set(`Cache-Control`, `no-cache`).json(await party.info());
    } catch {
      res.status(500).json({ error: `Couldn't build party info` });
    }
  });
  return router;
};
