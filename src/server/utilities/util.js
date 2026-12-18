import { logger } from "./logger.js";

export const shuffleArray = (arr, random = Math.random) => {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

// Interleave results from several providers: a1, b1, c1, a2, b2, ...
export const mergeResults = lists => {
  const longest = lists.reduce((max, l) => Math.max(max, l.length), 0);
  const merged = [];
  for (let i = 0; i < longest; i++) {
    for (const list of lists) {
      if (i < list.length) merged.push(list[i]);
    }
  }
  return merged;
};

const bigrams = s => {
  const out = new Map();
  for (let i = 0; i < s.length - 1; i++) {
    const g = s.slice(i, i + 2);
    out.set(g, (out.get(g) || 0) + 1);
  }
  return out;
};

// Sørensen–Dice coefficient on character bigrams, 0..1
export const diceCoefficient = (a, b) => {
  a = String(a).toLowerCase().replace(/\s+/g, ` `).trim();
  b = String(b).toLowerCase().replace(/\s+/g, ` `).trim();
  if (a === b) return 1;
  if (a.length < 2 || b.length < 2) return 0;
  const ga = bigrams(a);
  const gb = bigrams(b);
  let overlap = 0;
  for (const [g, n] of ga) overlap += Math.min(n, gb.get(g) || 0);
  return (2 * overlap) / (a.length - 1 + (b.length - 1));
};

const serverLog = logger(`server`);
const asText = arg => (arg instanceof Error ? arg.message : typeof arg === `object` && arg !== null ? JSON.stringify(arg) : String(arg));

export const log = (...args) => serverLog.info(args.map(asText).join(` `));

// Only http(s) URLs may reach yt-dlp, so nobody can make it read local files
export const isHttpUrl = value => {
  if (typeof value !== `string`) return false;
  try {
    const { protocol } = new URL(value);
    return protocol === `http:` || protocol === `https:`;
  } catch {
    return false;
  }
};

// Runs fn at once, then at most once per `ms`; calls in between collapse into one trailing run
export const throttle = (fn, ms) => {
  let last = -Infinity;
  let timer = null;
  return () => {
    if (timer) return;
    const wait = last + ms - Date.now();
    if (wait <= 0) {
      last = Date.now();
      fn();
      return;
    }
    timer = setTimeout(() => {
      timer = null;
      last = Date.now();
      fn();
    }, wait);
  };
};

// Socket payloads can be anything; handlers destructure this instead
export const asObject = value => (value && typeof value === `object` && !Array.isArray(value) ? value : {});
