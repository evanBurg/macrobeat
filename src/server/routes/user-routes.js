import { Router } from "express";
import { User } from "../models/index.js";

const router = Router();

router.get(`/check-taken/:userName`, (req, res) => {
  res.send(User.isUserNameTaken(req.params.userName));
});

router.get(`/:id/avatar`, (req, res) => {
  const row = User.getAvatar(req.params.id);
  if (!row) return res.sendStatus(404);
  res.set(`Content-Type`, row.avatar_mime);
  res.set(`X-Content-Type-Options`, `nosniff`);
  res.set(`Cache-Control`, req.query.v ? `public, max-age=31536000, immutable` : `no-cache`);
  res.send(Buffer.from(row.avatar));
});

export default router;
