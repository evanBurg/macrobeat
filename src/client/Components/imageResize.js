export const AVATAR_SIZE = 256;
export const MAX_ORIGINAL = 25 * 1024 * 1024;
export const SOFT_LIMIT = 500 * 1024;
export const HARD_LIMIT = 1024 * 1024;

// Tried in order until the result fits under SOFT_LIMIT
export const ATTEMPTS = [
  { max: 256, quality: 0.85 },
  { max: 256, quality: 0.6 },
  { max: 192, quality: 0.6 },
  { max: 128, quality: 0.5 }
];

// The centred square to cut from the source, scaled down to at most `max` pixels
export const squareCrop = (width, height, max = AVATAR_SIZE) => {
  const side = Math.min(width, height);
  return { sx: Math.round((width - side) / 2), sy: Math.round((height - side) / 2), side, size: Math.min(side, max) };
};

export const checkFile = file => {
  if (!file || !String(file.type).startsWith("image/")) return "That isn't an image. Choose a JPEG or PNG, or one of the faces.";
  if (file.size > MAX_ORIGINAL) return "That photo is over 25 MB. Choose a smaller one, or one of the faces.";
  return null;
};

export const DECODE_ERROR = "Couldn't read that photo. HEIC pictures don't work in every browser, so choose a JPEG or PNG, or one of the faces.";

// A data URL is about 4/3 of the bytes it carries
export const dataUrlBytes = url => Math.ceil(((url.length - url.indexOf(",") - 1) * 3) / 4);

const readAsDataUrl = blob =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });

const loadImage = file =>
  new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error(DECODE_ERROR));
    };
    img.src = url;
  });

// Decoding happens off the main thread where createImageBitmap exists; the <img> path applies EXIF orientation itself
const decode = async file => {
  if (typeof createImageBitmap === "function") {
    try {
      const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
      return { source: bitmap, width: bitmap.width, height: bitmap.height, close: () => bitmap.close() };
    } catch {
      // fall through to the <img> path
    }
  }
  const img = await loadImage(file);
  return { source: img, width: img.naturalWidth, height: img.naturalHeight, close: () => {} };
};

const encode = async (image, { max, quality }) => {
  const { sx, sy, side, size } = squareCrop(image.width, image.height, max);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  canvas.getContext("2d").drawImage(image.source, sx, sy, side, side, 0, 0, size, size);
  const toBlob = type => new Promise(resolve => canvas.toBlob(resolve, type, quality));
  let blob = await toBlob("image/webp");
  if (!blob || blob.type !== "image/webp") blob = await toBlob("image/jpeg");
  if (!blob) throw new Error(DECODE_ERROR);
  return readAsDataUrl(blob);
};

// A square WebP (JPEG where WebP isn't available) data URL, never sending the original
export const resizeAvatar = async file => {
  const problem = checkFile(file);
  if (problem) throw new Error(problem);
  const image = await decode(file);
  try {
    if (!(image.width > 0 && image.height > 0)) throw new Error(DECODE_ERROR);
    let result = null;
    for (const attempt of ATTEMPTS) {
      result = await encode(image, attempt);
      if (dataUrlBytes(result) <= SOFT_LIMIT) break;
    }
    if (!result || dataUrlBytes(result) > HARD_LIMIT) throw new Error("That photo is too detailed to shrink. Try another, or choose one of the faces.");
    return result;
  } finally {
    image.close();
  }
};
