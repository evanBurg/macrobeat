import { createRateLimiter } from "../utilities/rate-limit.js";

export const MAX_TRIES = 5;
export const WINDOW_MS = 10 * 60 * 1000;

export const NOT_VALID = `That host link isn't valid`;
export const TOO_MANY = `Too many tries. Wait a few minutes.`;

// Every try counts against both the user and their IP address; `check` returns a verdict
export const createHostClaim = ({ hostSecret, now = () => Date.now() }) => {
  const limiter = createRateLimiter({ max: MAX_TRIES, windowMs: WINDOW_MS, now });

  const check = ({ userId, address, secret }) => {
    const keys = [`user:${userId}`, `ip:${address}`];
    if (!keys.every(limiter.allows)) return { ok: false, message: TOO_MANY };
    keys.forEach(limiter.hit);
    return hostSecret.matches(secret) ? { ok: true } : { ok: false, message: NOT_VALID };
  };

  return { check };
};
