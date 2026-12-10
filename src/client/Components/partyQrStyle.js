import { contrast, toHsl, fromHsl } from "./accent";

export const VARIANTS = ["aurora", "glass", "record"];
export const DEFAULT_VARIANT = "glass";

// Error correction H leaves room for the logo; the mark covers at most about 22% of the code's width
export const LOGO_SIZE = 0.16;
const MIN_CONTRAST = 7;
const FALLBACK_HUE = 230;

const PAPER = [247, 248, 252];
const SLEEVE = [244, 239, 230];
const GLASS = [18, 20, 29];
const SNOW = [244, 246, 255];
const INK = [20, 22, 31];

export const hex = rgb => `#${rgb.map(v => v.toString(16).padStart(2, "0")).join("")}`;

// Moves the lightness toward black or white until the colour reads against the background
export const legible = (rgb, bg, direction, min = MIN_CONTRAST) => {
  const [h, s, l0] = toHsl(rgb);
  let l = l0;
  let out = rgb;
  while (contrast(out, bg) < min && (direction < 0 ? l > 0 : l < 1)) {
    l = Math.min(1, Math.max(0, l + direction * 0.02));
    out = fromHsl(h, s, l);
  }
  return out;
};

const darker = (rgb, bg, min) => legible(rgb, bg, -1, min);
const lighter = (rgb, bg, min) => legible(rgb, bg, 1, min);

// A hue partner for the accent; near-greys borrow the default blue so the gradient still has colour
export const partner = rgb => {
  const [h, s] = toHsl(rgb);
  const base = s < 0.15 ? FALLBACK_HUE : h;
  return fromHsl((base + 130) % 360, Math.min(0.75, Math.max(0.6, s)), 0.5);
};

const markShapes = fg => `
  <rect x="270" y="212" width="470" height="84" rx="10" fill="${fg}"/>
  <rect x="270" y="290" width="22" height="54" fill="${fg}"/><rect x="718" y="290" width="22" height="54" fill="${fg}"/>
  <rect x="187" y="354" width="636" height="306" rx="14" fill="none" stroke="${fg}" stroke-width="26"/>
  <circle cx="338" cy="506" r="133" fill="${fg}"/>
  <rect x="495" y="373" width="310" height="95" rx="10" fill="${fg}"/>
  <circle cx="653" cy="527" r="48" fill="${fg}"/><circle cx="757" cy="527" r="48" fill="${fg}"/>
  <rect x="753" y="588" width="52" height="20" rx="10" fill="${fg}"/>
  <rect x="633" y="620" width="32" height="20" rx="10" fill="${fg}"/><rect x="677" y="620" width="128" height="20" rx="10" fill="${fg}"/>`;

// The radio from the logo on a round badge; the badge keeps modules away from the glyph
export const logoMark = ({ glyph, badge, ring }) => {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="200" height="200">
  <circle cx="50" cy="50" r="49" fill="${badge}"${ring ? ` stroke="${ring}" stroke-width="3"` : ""}/>
  <g transform="translate(50 50) scale(0.082) translate(-505 -442)">${markShapes(glyph)}
    <circle cx="338" cy="506" r="48" fill="${badge}"/></g></svg>`;
  return `data:image/svg+xml;base64,${btoa(svg)}`;
};

const common = ({ data, size, mark, background, dots, eyeFrame, eyeDot }) => ({
  type: "canvas",
  width: size,
  height: size,
  margin: Math.max(8, Math.round(size * 0.05)),
  data,
  image: mark,
  qrOptions: { errorCorrectionLevel: "H" },
  imageOptions: { imageSize: LOGO_SIZE, margin: Math.round(size * 0.012), hideBackgroundDots: true, crossOrigin: "anonymous" },
  backgroundOptions: { color: background },
  dotsOptions: dots,
  cornersSquareOptions: eyeFrame,
  cornersDotOptions: eyeDot
});

const aurora = ({ data, size, accent }) => {
  const from = darker(accent, PAPER);
  const to = darker(partner(accent), PAPER);
  const gradient = { type: "linear", rotation: Math.PI / 4, colorStops: [{ offset: 0, color: hex(from) }, { offset: 1, color: hex(to) }] };
  return common({
    data,
    size,
    background: hex(PAPER),
    mark: logoMark({ glyph: hex(from), badge: "#ffffff", ring: hex(to) }),
    dots: { type: "rounded", gradient },
    eyeFrame: { type: "extra-rounded", color: hex(from) },
    eyeDot: { type: "dot", color: hex(to) }
  });
};

const glass = ({ data, size, accent }) => {
  const eyes = hex(lighter(accent, GLASS));
  return common({
    data,
    size,
    background: hex(GLASS),
    mark: logoMark({ glyph: hex(SNOW), badge: hex(GLASS), ring: eyes }),
    dots: { type: "classy-rounded", color: hex(SNOW) },
    eyeFrame: { type: "extra-rounded", color: eyes },
    eyeDot: { type: "dot", color: eyes }
  });
};

// Eyes are speaker cones: a ring around a round driver
const record = ({ data, size, accent }) => {
  const cone = darker(accent, SLEEVE);
  return common({
    data,
    size,
    background: hex(SLEEVE),
    mark: logoMark({ glyph: hex(INK), badge: hex(cone) }),
    dots: { type: "extra-rounded", color: hex(INK) },
    eyeFrame: { type: "dot", color: hex(INK) },
    eyeDot: { type: "dot", color: hex(cone) }
  });
};

const BUILDERS = { aurora, glass, record };

// Options for QRCodeStyling; `accent` is an [r, g, b] array
export const qrOptions = (variant, { data, size, accent }) => (BUILDERS[variant] || BUILDERS[DEFAULT_VARIANT])({ data, size, accent });

export const parseRgb = text => {
  const parts = String(text).split(",").map(part => parseInt(part, 10));
  return parts.length === 3 && parts.every(Number.isFinite) ? parts : [124, 156, 255];
};
