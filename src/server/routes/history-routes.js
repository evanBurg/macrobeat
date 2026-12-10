import { Router } from "express";
import { getHistory, getStats } from "../services/history-query.js";

const router = Router();

router.get(`/history`, (req, res) => {
  const limit = Number.parseInt(req.query.limit, 10);
  const before = Number(req.query.before);
  res.json(getHistory({ limit: limit || undefined, before: req.query.before && Number.isFinite(before) ? before : undefined }));
});

router.get(`/stats`, (req, res) => res.json(getStats()));

export default router;
