export const EMOJI = ["🔥", "❤️", "😂", "👏", "🙌", "🎉", "💃", "🤯"];

// Friend photo stickers in public/img/stickers; the server keeps the same list
export const STICKERS = ["mohawk-grin", "bob-shades", "big-shades", "hoodie-shades", "straw-sip", "mohawk-up", "frog-hat-cat", "reaching-cat"];

export const MAX_FLOATING = 25;
export const FLOAT_MS = 4000;

// Newest last; the oldest drop off once the screen is full
export const withReaction = (list, item, max = MAX_FLOATING) => [...list, item].slice(-max);

// Where one reaction starts and how it drifts, from three random numbers in [0, 1)
export const floatOf = (reaction, id, random = Math.random) => ({
  id,
  emoji: reaction.emoji,
  sticker: reaction.sticker,
  userId: reaction.userId,
  left: Math.round(8 + random() * 84),
  drift: Math.round((random() - 0.5) * 120),
  delay: Math.round(random() * 200)
});
