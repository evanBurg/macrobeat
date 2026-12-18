import { Status, User } from "../models/index.js";
import { createRateLimiter } from "../utilities/rate-limit.js";
import { cleanLine, charCount } from "../utilities/text.js";
import { parseDrawing, parseStored } from "../utilities/drawing.js";
import { asObject } from "../utilities/util.js";
import { logger } from "../utilities/logger.js";
import { isHost, isIdentified } from "./permissions.js";

const log = logger(`chat`);

export const STATUS_MAX_CHARS = 40;
export const STATUS_TTL_MS = 12 * 3600 * 1000;

const setLimiter = createRateLimiter({ max: 10, windowMs: 10 * 60 * 1000 });
const pairLimiter = createRateLimiter({ max: 1, windowMs: 30 * 1000 });
const pokeLimiter = createRateLimiter({ max: 20, windowMs: 3600 * 1000 });

export const resetLimits = () => [setLimiter, pairLimiter, pokeLimiter].forEach(limiter => limiter.reset());

const deny = message => ({ ok: false, message });

const toStatus = row => ({
  text: row.text,
  drawing: parseStored(row.drawing_json),
  updatedAt: row.updated_at,
  expiresAt: row.expires_at
});

export const setStatus = (userId, data, now = Date.now()) => {
  const { text: rawText, drawing: rawDrawing } = asObject(data);
  const text = cleanLine(rawText);
  if (charCount(text) > STATUS_MAX_CHARS) return deny(`Statuses are ${STATUS_MAX_CHARS} characters at most`);
  let drawing = null;
  if (rawDrawing != null) {
    const parsed = parseDrawing(rawDrawing);
    if (!parsed.ok) return deny(parsed.message);
    drawing = parsed.drawing;
  }
  if (!text && !drawing) return deny(`Write or draw something for your status`);
  if (!setLimiter.take(userId)) return deny(`You're changing your status too fast`);
  const row = { userId, text, drawingJson: drawing && JSON.stringify(drawing), updatedAt: now, expiresAt: now + STATUS_TTL_MS };
  Status.set(row);
  log.debug(`status set`, { userId, chars: charCount(text), drawing: drawing ? true : undefined });
  return { ok: true, status: toStatus({ text, drawing_json: row.drawingJson, updated_at: now, expires_at: row.expiresAt }) };
};

// Anyone clears their own status; hosts clear anyone's
export const clearStatus = (actor, targetId) => {
  const target = typeof targetId === `string` && targetId ? targetId : actor.unique_id;
  if (target !== actor.unique_id && !isHost(actor)) return deny(`Only hosts can clear other people's statuses`);
  const cleared = Status.clear(target);
  log.debug(`status cleared`, { userId: target, by: actor.user_name, cleared });
  return { ok: true, userId: target, cleared };
};

export const listStatuses = (now = Date.now()) =>
  Status.listActive(now).map(row => ({ userId: row.user_id, ...toStatus(row) }));

// Returns the ids whose statuses just ran out
export const sweepExpired = (now = Date.now()) => Status.purgeExpired(now);

export const poke = (from, toId) => {
  const target = typeof toId === `string` ? User.findUser(toId) : null;
  if (!isIdentified(target) || target.banned) return deny(`Couldn't find that person`);
  if (target.unique_id === from) return deny(`You can't poke yourself`);
  const pair = `${from}>${target.unique_id}`;
  if (!pairLimiter.allows(pair)) return deny(`Give ${target.user_name} a moment before poking again`);
  if (!pokeLimiter.allows(from)) return deny(`You've poked a lot lately, take a breather`);
  pairLimiter.hit(pair);
  pokeLimiter.hit(from);
  log.debug(`poke`, { from, to: target.user_name });
  return { ok: true, to: target.unique_id };
};
