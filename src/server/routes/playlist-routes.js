import { Router } from "express";
import { playlists } from "../services/index.js";
import { requireMember } from "./member-gate.js";

const router = Router();

router.get(`/playlists`, (req, res) => res.json(playlists.list()));

router.get(`/playlists/daily`, (req, res) => res.json(playlists.listDaily()));

router.get(`/playlists/daily/:day`, (req, res) => {
  const daily = playlists.getDaily(req.params.day);
  return daily ? res.json(daily) : res.sendStatus(404);
});

// One 50-song part of the YouTube link at a time, so the client can show progress
const exportRoute = tracksOf => async (req, res) => {
  const tracks = tracksOf(req);
  if (!tracks) return res.sendStatus(404);
  try {
    res.json(await playlists.exportPart(tracks, Number(req.query.from)));
  } catch {
    res.sendStatus(502);
  }
};

router.get(`/playlists/daily/:day/export`, requireMember, exportRoute(req => playlists.getDaily(req.params.day)?.tracks));

router.get(`/playlists/:id/export`, requireMember, exportRoute(req => playlists.get(Number(req.params.id))?.tracks));

router.get(`/playlists/:id`, (req, res) => {
  const playlist = playlists.get(Number(req.params.id));
  return playlist ? res.json(playlist) : res.sendStatus(404);
});

export default router;
