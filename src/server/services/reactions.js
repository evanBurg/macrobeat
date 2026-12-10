import { createRateLimiter } from "../utilities/rate-limit.js";

export const EMOJIS = [`🔥`, `❤️`, `😂`, `👏`, `🙌`, `🎉`, `💃`, `🤯`];

const plain = emoji => emoji.replaceAll(`️`, ``);

export const createReactions = ({ now = Date.now } = {}) => {
  const limiter = createRateLimiter({ max: 6, windowMs: 10000, now });

  return {
    react: (userId, emoji) => {
      const known = typeof emoji === `string` ? EMOJIS.find(e => plain(e) === plain(emoji)) : null;
      if (!known) return { ok: false, message: `That reaction isn't available` };
      if (!limiter.take(userId)) return { ok: false, silent: true, message: `Slow down, too many reactions` };
      return { ok: true, reaction: { emoji: known, userId, at: now() } };
    },
    reset: limiter.reset
  };
};
