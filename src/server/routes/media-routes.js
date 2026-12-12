import { Router } from "express";

// Serves cached audio; sendFile handles HTTP Range (206) for seeking.
const mediaroutes = cache => {
  const router = Router();

  router.get(`/:key`, (req, res) => {
    const row = /^[a-f0-9]+$/.test(req.params.key) ? cache.lookup(req.params.key) : null;
    if (!row) return res.status(404).send(`Not cached`);
    res.set(`Cache-Control`, `private, max-age=3600`);
    res.sendFile(row.path, err => {
      if (err && !res.headersSent) res.status(err.statusCode || 500).end();
    });
  });

  return router;
};

export default mediaroutes;
