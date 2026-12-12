import { Router } from "express";
import { chat } from "../services/index.js";
import { User } from "../models/index.js";
import { requireMember } from "./member-gate.js";

const router = Router();

router.get(`/chat/room`, requireMember, (req, res) => {
  const limit = Number.parseInt(req.query.limit, 10);
  const before = Number(req.query.before);
  const page = chat.timeline(req.member.unique_id, { limit: limit || undefined, before: req.query.before ? before : undefined });
  // Senders may have left, so their names and avatar versions travel with the page
  const ids = [...new Set(page.items.flatMap(m => [m.from, m.to]).filter(Boolean))];
  res.json({ ...page, users: User.findMany(ids) });
});

router.get(`/chat/unread`, requireMember, (req, res) => res.json({ unread: chat.unreadCount(req.member.unique_id) }));

export default router;
