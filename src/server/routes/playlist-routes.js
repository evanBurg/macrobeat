import { Router } from "express";
import { playlists } from "../services/index.js";

const router = Router();

router.get(`/playlists`, (req, res) => res.json(playlists.list()));

router.get(`/playlists/daily`, (req, res) => res.json(playlists.listDaily()));

router.get(`/playlists/daily/:day`, (req, res) => {
  const daily = playlists.getDaily(req.params.day);
  return daily ? res.json(daily) : res.sendStatus(404);
});

router.get(`/playlists/:id`, (req, res) => {
  const playlist = playlists.get(Number(req.params.id));
  return playlist ? res.json(playlist) : res.sendStatus(404);
});

export default router;
