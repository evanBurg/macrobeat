export const DEFAULT_ACCENT = { color: "#7c9cff", rgb: [124, 156, 255], text: "#0b0d14" };

const luminance = ([r, g, b]) => {
  const f = v => {
    v /= 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
};

export const contrast = (a, b) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

export const toHsl = ([r, g, b]) => {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  if (d === 0) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1));
  let h;
  if (max === r) h = ((g - b) / d) % 6;
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return [(h * 60 + 360) % 360, s, l];
};

export const fromHsl = (h, s, l) => {
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return [r, g, b].map(v => Math.round((v + m) * 255));
};

// Dark text on light accents, light text otherwise, whichever reads better
export const buildAccent = rgb => {
  const dark = [11, 13, 20];
  const text = contrast(rgb, dark) >= contrast(rgb, [255, 255, 255]) ? "#0b0d14" : "#ffffff";
  return { color: `rgb(${rgb.join(",")})`, rgb, text };
};

const pick = data => {
  const buckets = new Map();
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 200) continue;
    const [h, s, l] = toHsl([data[i], data[i + 1], data[i + 2]]);
    if (l < 0.12 || l > 0.92) continue;
    const key = Math.round(h / 20);
    const weight = s * s + 0.02;
    const b = buckets.get(key) || { w: 0, h: 0, s: 0, x: 0, y: 0 };
    b.w += weight;
    b.s += s * weight;
    b.x += Math.cos((h * Math.PI) / 180) * weight;
    b.y += Math.sin((h * Math.PI) / 180) * weight;
    buckets.set(key, b);
  }
  let best = null;
  buckets.forEach(b => {
    if (!best || b.w > best.w) best = b;
  });
  if (!best) return null;
  const h = ((Math.atan2(best.y, best.x) * 180) / Math.PI + 360) % 360;
  const s = Math.min(0.85, Math.max(0.35, best.s / best.w));
  return buildAccent(fromHsl(h, s, 0.62));
};

const cache = new Map();

export const getAccent = url =>
  !url
    ? Promise.resolve(DEFAULT_ACCENT)
    : cache.get(url) ||
      (cache.set(
        url,
        new Promise(resolve => {
          const img = new Image();
          img.crossOrigin = "anonymous";
          img.onload = () => {
            try {
              const canvas = document.createElement("canvas");
              canvas.width = canvas.height = 24;
              const ctx = canvas.getContext("2d", { willReadFrequently: true });
              ctx.drawImage(img, 0, 0, 24, 24);
              resolve(pick(ctx.getImageData(0, 0, 24, 24).data) || DEFAULT_ACCENT);
            } catch (e) {
              resolve(DEFAULT_ACCENT);
            }
          };
          img.onerror = () => resolve(DEFAULT_ACCENT);
          img.src = url;
        })
      ),
      cache.get(url));

// The accent is a root CSS variable so every screen follows the current artwork
export const applyAccent = accent => {
  const style = document.documentElement.style;
  style.setProperty("--accent", accent.color);
  style.setProperty("--accent-rgb", accent.rgb.join(", "));
  style.setProperty("--on-accent", accent.text);
};
