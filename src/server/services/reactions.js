export const EMOJIS = [`🔥`, `❤️`, `😂`, `👏`, `🙌`, `🎉`, `💃`, `🤯`];

// Friend photo stickers, served from public/img/stickers/<id>.webp
export const STICKERS = [`mohawk-grin`, `bob-shades`, `big-shades`, `hoodie-shades`, `straw-sip`, `mohawk-up`, `frog-hat-cat`, `reaching-cat`];

const plain = emoji => emoji.replaceAll(`️`, ``);

// No rate limit: spamming reactions is half the fun, and the TV caps how many float at once
export const createReactions = ({ now = Date.now } = {}) => ({
  react: (userId, emoji) => {
    const known = typeof emoji === `string` ? EMOJIS.find(e => plain(e) === plain(emoji)) : null;
    if (!known) return { ok: false, message: `That reaction isn't available` };
    return { ok: true, reaction: { emoji: known, userId, at: now() } };
  },
  sticker: (userId, sticker) => {
    if (!STICKERS.includes(sticker)) return { ok: false, message: `That sticker isn't available` };
    return { ok: true, reaction: { sticker, userId, at: now() } };
  }
});
