import { Router } from "express";
import { settings } from "../services/index.js";

export default ({ capabilities }) => {
  const router = Router();
  router.get(`/settings`, (req, res) => res.set(`Cache-Control`, `no-cache`).json({ settings: settings.all(), capabilities: capabilities() }));
  return router;
};
