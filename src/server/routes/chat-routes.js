import { Router } from "express";
import { chat } from "../services/index.js";
import { requireMember } from "./member-gate.js";

const router = Router();

router.get(`/chat/room`, requireMember, (req, res) => {
  const limit = Number.parseInt(req.query.limit, 10);
  const before = Number(req.query.before);
  res.json(chat.timeline(req.member.unique_id, { limit: limit || undefined, before: req.query.before ? before : undefined }));
});

router.get(`/chat/unread`, requireMember, (req, res) => res.json({ unread: chat.unreadCount(req.member.unique_id) }));

export default router;
