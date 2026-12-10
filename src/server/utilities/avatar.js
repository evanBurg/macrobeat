export const AVATAR_MAX_BYTES = 2 * 1024 * 1024;
export const AVATAR_MIMES = [`image/png`, `image/jpeg`, `image/webp`, `image/gif`];

const DATA_URL = /^data:([a-z]+\/[a-z0-9.+-]+);base64,([A-Za-z0-9+/]+={0,2})$/i;

// Returns { mime, data } for a valid image data URL, or null
export const decodeDataUrl = (dataUrl, maxBytes = AVATAR_MAX_BYTES) => {
  if (typeof dataUrl !== `string`) return null;
  const match = DATA_URL.exec(dataUrl);
  if (!match) return null;
  const mime = match[1].toLowerCase();
  if (!AVATAR_MIMES.includes(mime)) return null;
  const data = Buffer.from(match[2], `base64`);
  if (data.length === 0 || data.length > maxBytes) return null;
  return { mime, data };
};
