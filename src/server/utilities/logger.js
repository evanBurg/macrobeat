import fs from "node:fs";
import path from "node:path";
import { LOG_DIR, LOG_LEVEL } from "./config.js";

const LEVELS = { debug: 10, info: 20, warn: 30, error: 40 };
const KEEP_DAYS = 7;
const TAG_WIDTH = 8;
const FILE_NAME = /^macrobeat-(\d{4}-\d{2}-\d{2})\.log$/;
const MASK = `[redacted]`;

const COLORS = { debug: 90, info: 36, warn: 33, error: 31 };
const paint = (code, text) => `\x1b[${code}m${text}\x1b[0m`;

const extraSecrets = new Set();

/** Masks `value` in every line from now on (for secrets that aren't in the environment, like a saved host secret). */
export const registerSecret = value => {
  const s = typeof value === `string` ? value.trim() : ``;
  if (s.length >= 3) extraSecrets.add(s);
};

const PATTERNS = [
  [/(x-plex-token["']?\s*[:=]\s*["']?)[^\s&"',;}]+/gi, `$1${MASK}`],
  [/([?&;]\s*[\w-]*(?:token|secret)=)[^\s&"'#]+/gi, `$1${MASK}`],
  [/((?:^|[\s"'{,])(?:token|secret)["']?\s*[:=]\s*["']?)[^\s&"',;}]+/gi, `$1${MASK}`],
  [/(authorization["']?\s*[:=]\s*["']?(?:bearer|basic)\s+)[^\s"',}]+/gi, `$1${MASK}`],
  [/(\b(?:set-)?cookie["']?\s*[:=]\s*).+/gi, `$1${MASK}`],
  [/(\/host\/)[^\s/?#"']+/g, `$1${MASK}`]
];

/** Hides secrets, tokens and cookies in a log line. */
export const redact = (text, env = process.env) => {
  let out = String(text);
  const secrets = [env.HOST_SECRET?.trim(), env.PLEX_TOKEN?.trim(), ...extraSecrets].filter(s => s && s.length >= 3);
  for (const s of secrets) out = out.split(s).join(MASK);
  for (const [pattern, replacement] of PATTERNS) out = out.replace(pattern, replacement);
  return out;
};

const pad = n => String(n).padStart(2, `0`);

export const localDay = date => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

const clock = date => `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;

// Local time with its offset, so file lines match the wall clock at the party
const isoLocal = date => {
  const offset = -date.getTimezoneOffset();
  const sign = offset >= 0 ? `+` : `-`;
  const abs = Math.abs(offset);
  const ms = String(date.getMilliseconds()).padStart(3, `0`);
  return `${localDay(date)}T${clock(date)}.${ms}${sign}${pad(Math.floor(abs / 60))}:${pad(abs % 60)}`;
};

const formatValue = value => {
  if (value instanceof Error) value = value.message;
  if (typeof value === `object` && value !== null) value = JSON.stringify(value);
  const s = String(value);
  return s === `` || /[\s"]/.test(s) ? JSON.stringify(s) : s;
};

/** `{ by: "Kev", ms: 12 }` as `by=Kev ms=12`. Undefined values are left out. */
export const formatFields = fields =>
  Object.entries(fields || {})
    .filter(([, v]) => v !== undefined)
    .map(([k, v]) => `${k}=${formatValue(v)}`)
    .join(` `);

const stacks = fields =>
  Object.values(fields || {})
    .filter(v => v instanceof Error && v.stack)
    .map(v => v.stack.split(`\n`).map(line => `    ${line}`).join(`\n`));

/** Deletes macrobeat-*.log files from before the last `keepDays` days. */
export const pruneLogs = (dir, today, keepDays = KEEP_DAYS) => {
  const cutoff = new Date(today);
  cutoff.setDate(cutoff.getDate() - (keepDays - 1));
  const oldest = localDay(cutoff);
  for (const name of fs.readdirSync(dir)) {
    const day = FILE_NAME.exec(name)?.[1];
    if (day && day < oldest) fs.rmSync(path.join(dir, name), { force: true });
  }
};

const fileSink = ({ dir, onFail }) => {
  let day = null;
  let stream = null;
  let failed = false;

  const fail = err => {
    if (failed) return;
    failed = true;
    stream?.destroy();
    stream = null;
    onFail(err);
  };

  const open = now => {
    stream?.end();
    day = localDay(now);
    try {
      fs.mkdirSync(dir, { recursive: true });
      pruneLogs(dir, now);
    } catch (err) {
      return fail(err);
    }
    stream = fs.createWriteStream(path.join(dir, `macrobeat-${day}.log`), { flags: `a` });
    stream.on(`error`, fail);
  };

  return {
    write: (now, text) => {
      if (failed) return;
      if (localDay(now) !== day) open(now);
      stream?.write(`${text}\n`);
    },
    close: () => new Promise(resolve => (stream ? stream.end(resolve) : resolve()))
  };
};

/**
 * Builds a logger factory. Console shows `level` and up; the file (when `dir` is set) gets everything.
 * `print` is where console lines go and `now` gives the time, both swappable for tests.
 */
export const createLogging = ({ level = `info`, dir = null, color = false, print = line => console.log(line), now = () => new Date() } = {}) => {
  const threshold = LEVELS[level] ?? LEVELS.info;
  const sink = dir
    ? fileSink({ dir, onFail: err => print(redact(`${clock(now())} WARN  logger   can't write log files to ${dir}: ${err.message}`)) })
    : null;

  const emit = (lvl, tag, message, fields) => {
    const toConsole = LEVELS[lvl] >= threshold;
    if (!toConsole && !sink) return;
    const at = now();
    const name = lvl.toUpperCase().padEnd(5);
    const body = [String(message), formatFields(fields)].filter(Boolean).join(`  `);
    if (toConsole) {
      const parts = color
        ? [paint(2, clock(at)), paint(COLORS[lvl], name), paint(35, tag.padEnd(TAG_WIDTH)), lvl === `debug` ? paint(2, body) : body]
        : [clock(at), name, tag.padEnd(TAG_WIDTH), body];
      print(redact(parts.join(` `)));
    }
    if (sink) {
      const extra = stacks(fields);
      sink.write(at, redact([`${isoLocal(at)} ${name} ${tag.padEnd(TAG_WIDTH)} ${body}`, ...extra].join(`\n`)));
    }
  };

  const logger = tag => ({
    debug: (message, fields) => emit(`debug`, tag, message, fields),
    info: (message, fields) => emit(`info`, tag, message, fields),
    warn: (message, fields) => emit(`warn`, tag, message, fields),
    error: (message, fields) => emit(`error`, tag, message, fields)
  });

  return { logger, close: () => sink?.close() ?? Promise.resolve() };
};

const useColor = Boolean(process.stdout.isTTY) && !(`NO_COLOR` in process.env);
// Tests never write log files into the real data folder
const defaults = createLogging({ level: LOG_LEVEL, dir: process.env.VITEST ? null : LOG_DIR, color: useColor });

/** `logger("playback").info("paused", { by: "Kev" })` */
export const logger = defaults.logger;

/** Prints to the console only, never the log file. For the host link, which Kev needs to see but shouldn't be saved. */
export const printPrivate = message => console.log(message);

const http = logger(`http`);

/** Logs each request when it finishes: debug normally, warn on a 5xx. Static assets are skipped. */
export const httpLogger = (req, res, next) => {
  const url = req.originalUrl || req.url;
  if (url.startsWith(`/assets/`)) return next();
  const started = process.hrtime.bigint();
  res.on(`close`, () => {
    const fields = {
      status: res.statusCode,
      ms: Math.round(Number(process.hrtime.bigint() - started) / 1e6),
      range: url.startsWith(`/media`) ? req.headers.range : undefined,
      aborted: res.writableFinished ? undefined : true
    };
    const line = `${req.method} ${url}`;
    if (res.statusCode >= 500) http.warn(line, fields);
    else http.debug(line, fields);
  });
  next();
};
