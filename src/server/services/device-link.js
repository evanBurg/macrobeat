import crypto from "node:crypto";
import { createRateLimiter } from "../utilities/rate-limit.js";

export const CODE_LENGTH = 6;
// No 0/O, 1/I or L, so a code read off a screen can't be misheard
export const ALPHABET = `ABCDEFGHJKMNPQRSTUVWXYZ23456789`;
export const TTL_MS = 5 * 60 * 1000;
// Expired codes are remembered a while so the person hears "expired" instead of "doesn't exist"
const REMEMBER_MS = 30 * 60 * 1000;

export const EXPIRED = `That code expired, grab a new one`;
export const UNKNOWN = `That code doesn't exist`;
export const OWN_CODE = `That's this device's own code`;
export const TOO_FAST = `Slow down, try again in a minute`;

export const normalize = value => (typeof value === `string` ? value.toUpperCase().replace(/[^A-Z0-9]/g, ``) : ``);

const deny = message => ({ ok: false, message });

const randomCode = random => Array.from({ length: CODE_LENGTH }, () => ALPHABET[random(ALPHABET.length)]).join(``);

/**
 * Single-use codes that let a second device join an existing profile.
 * A person has at most one live code; asking for another replaces it.
 */
export const createDeviceLinks = ({ now = () => Date.now(), random = max => crypto.randomInt(max) } = {}) => {
  const byCode = new Map();
  const codeOf = new Map();
  const createLimiter = createRateLimiter({ max: 5, windowMs: 60 * 1000, now });
  const redeemLimiter = createRateLimiter({ max: 8, windowMs: 60 * 1000, now });

  const forget = code => {
    const entry = byCode.get(code);
    byCode.delete(code);
    if (entry && codeOf.get(entry.userId) === code) codeOf.delete(entry.userId);
  };

  const sweep = () => byCode.forEach((entry, code) => now() - entry.expiresAt > REMEMBER_MS && forget(code));

  const create = userId => {
    if (!createLimiter.take(userId)) return deny(TOO_FAST);
    sweep();
    const old = codeOf.get(userId);
    if (old) forget(old);
    let code = randomCode(random);
    while (byCode.has(code)) code = randomCode(random);
    const expiresAt = now() + TTL_MS;
    byCode.set(code, { userId, expiresAt });
    codeOf.set(userId, code);
    return { ok: true, code, expiresAt };
  };

  // `who` is the redeeming device's id, so a person can't use up their own code
  const redeem = (rawCode, who) => {
    if (!redeemLimiter.take(who)) return deny(TOO_FAST);
    const code = normalize(rawCode);
    const entry = byCode.get(code);
    if (!entry) return deny(UNKNOWN);
    if (entry.userId === who) return deny(OWN_CODE);
    if (now() >= entry.expiresAt) return deny(EXPIRED);
    forget(code);
    return { ok: true, ownerId: entry.userId };
  };

  return { create, redeem };
};
