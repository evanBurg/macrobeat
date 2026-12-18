import { Chat, User } from "../models/index.js";
import { createRateLimiter } from "../utilities/rate-limit.js";
import { cleanBlock, charCount } from "../utilities/text.js";
import { parseDrawing, parseStored } from "../utilities/drawing.js";
import { asObject } from "../utilities/util.js";
import { logger } from "../utilities/logger.js";
import { isHost, isIdentified } from "./permissions.js";

const log = logger(`chat`);

export const MAX_CHARS = 500;
export const KEEP_MS = 30 * 24 * 3600 * 1000;
const DEFAULT_LIMIT = 50;
const MAX_LIMIT = 100;

const sendLimiter = createRateLimiter({ max: 8, windowMs: 10 * 1000 });

export const resetLimits = () => sendLimiter.reset();

const deny = message => ({ ok: false, message });

const toMessage = row => ({
  id: row.id,
  from: row.sender,
  to: row.recipient,
  text: row.text,
  drawing: parseStored(row.drawing_json),
  createdAt: row.created_at
});

// Timestamps never repeat, so `before` paging and read marks can't split a tie
const stamp = now => Math.max(now, Chat.lastCreatedAt() + 1);

// `to` makes it a whisper: only the sender and that person ever see it
export const send = (user, data, now = Date.now()) => {
  const { to, text: rawText, drawing: rawDrawing } = asObject(data);
  if (user.banned) return deny(`You can't chat`);
  let recipient = null;
  if (to != null) {
    const target = typeof to === `string` ? User.findUser(to) : null;
    if (!isIdentified(target) || target.banned) return deny(`Couldn't find that person`);
    if (target.unique_id === user.unique_id) return deny(`You can't whisper to yourself`);
    recipient = target.unique_id;
  }
  const text = cleanBlock(rawText);
  if (charCount(text) > MAX_CHARS) return deny(`Messages are ${MAX_CHARS} characters at most`);
  let drawing = null;
  if (rawDrawing != null) {
    const parsed = parseDrawing(rawDrawing);
    if (!parsed.ok) return deny(parsed.message);
    drawing = parsed.drawing;
  }
  if (!text && !drawing) return deny(`Write or draw something to send`);
  if (!sendLimiter.take(user.unique_id)) return deny(`You're sending messages too fast`);
  const createdAt = stamp(now);
  const drawingJson = drawing && JSON.stringify(drawing);
  const id = Chat.add({ from: user.unique_id, to: recipient, text, drawingJson, createdAt });
  log.debug(recipient ? `whisper sent` : `message sent`, { id, from: user.user_name, chars: charCount(text), drawing: drawing ? true : undefined });
  return { ok: true, message: { id, from: user.unique_id, to: recipient, text, drawing, createdAt } };
};

// Authors delete their own messages, whispers included. Hosts also delete room messages, never whispers.
export const remove = (user, id) => {
  const row = Number.isInteger(id) ? Chat.findById(id) : null;
  if (!row) return deny(`That message is already gone`);
  const own = row.sender === user.unique_id;
  if (!own && !(row.recipient === null && isHost(user))) return deny(`You can only delete your own messages`);
  Chat.deleteById(id);
  log.debug(`message deleted`, { id, by: user.user_name, own });
  return { ok: true, id, from: row.sender, to: row.recipient };
};

// The room timeline for one person: room messages plus the whispers they sent or received, oldest first
export const timeline = (userId, { before, limit } = {}) => {
  const size = Math.min(Math.max(Math.floor(limit) || DEFAULT_LIMIT, 1), MAX_LIMIT);
  const rows = Chat.getPage(userId, Number.isFinite(before) ? before : Number.MAX_SAFE_INTEGER, size + 1);
  const hasMore = rows.length > size;
  const page = rows.slice(0, size);
  return {
    items: page.map(toMessage).reverse(),
    nextBefore: hasMore ? page[page.length - 1].created_at : null,
    readUpTo: Chat.getRead(userId)
  };
};

export const unreadCount = userId => Chat.countUnread(userId);

export const markRead = (userId, data) => {
  const { upTo } = asObject(data);
  if (Number.isFinite(upTo) && upTo > 0) Chat.setRead(userId, upTo);
};

// Someone new starts with nothing unread: the room's history from before they joined isn't news to them
export const startFresh = userId => {
  const last = Chat.lastCreatedAt();
  if (last > 0) Chat.setRead(userId, last);
};

export const prune = (now = Date.now()) => Chat.pruneBefore(now - KEEP_MS);

// Who should hear about a message: everyone, or just the two people in a whisper
export const audience = message => (message.to === null ? null : [message.from, message.to]);
