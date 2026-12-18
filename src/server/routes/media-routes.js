import { Router } from "express";
import { logger } from "../utilities/logger.js";

const log = logger(`cache`);

// Serves cached audio; sendFile handles HTTP Range (206) for seeking.
const mediaroutes = cache => {
  const router = Router();

  router.get(`/:key`, (req, res) => {
    const row = /^[a-f0-9]+$/.test(req.params.key) ? cache.lookup(req.params.key) : null;
    if (!row) {
      log.warn(`media requested but not cached`, { key: req.params.key });
      return res.status(404).send(`Not cached`);
    }
    res.set(`Cache-Control`, `private, max-age=3600`);
    res.sendFile(row.path, err => {
      if (!err) return;
      // Speakers drop range requests all the time when seeking or skipping
      if (err.code === `ECONNABORTED` || err.code === `ECONNRESET`) log.debug(`media request dropped`, { key: req.params.key });
      else log.warn(`media send failed`, { key: req.params.key, err });
      if (!res.headersSent) res.status(err.statusCode || 500).end();
    });
  });

  return router;
};

export default mediaroutes;
