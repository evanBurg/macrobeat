import { Router } from "express";
import { User } from "../models/index.js";
import { avatarPresets } from "../utilities/index.js";
import { isHost } from "../services/permissions.js";

// Mounted at /api. `isOnline(id)` says whether a user has a live connection.
export default ({ isOnline = () => false } = {}) => {
  const router = Router();

  router.get(`/user/check-taken/:userName`, (req, res) => {
    res.send(User.isUserNameTaken(req.params.userName));
  });

  router.get(`/user/:id/avatar`, (req, res) => {
    const row = User.getAvatar(req.params.id);
    if (!row) return res.sendStatus(404);
    if (row.avatar_preset) {
      const preset = avatarPresets.findPreset(row.avatar_preset);
      if (!preset) return res.sendStatus(404);
      res.set(`Cache-Control`, `no-cache`);
      return res.redirect(302, preset.file);
    }
    if (!row.avatar) return res.sendStatus(404);
    res.set(`Content-Type`, row.avatar_mime);
    res.set(`X-Content-Type-Options`, `nosniff`);
    res.set(`Cache-Control`, req.query.v ? `public, max-age=31536000, immutable` : `no-cache`);
    res.send(Buffer.from(row.avatar));
  });

  router.get(`/avatars`, (req, res) => res.json(avatarPresets.manifest));

  // This is a LAN party app with no passwords: the caller's id is taken on trust, so any
  // client that knows a host's id can read this. It only exposes names, roles and avatars.
  router.get(`/users`, (req, res) => {
    if (!isHost(User.findUser(req.get(`x-macrobeat-user`) ?? ``))) return res.sendStatus(403);
    res.json(User.listAll().map(user => ({ ...user, online: isOnline(user.id) })));
  });

  return router;
};
