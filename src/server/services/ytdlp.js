import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { DATA_DIR } from "../utilities/config.js";
import { logger } from "../utilities/logger.js";

const log = logger(`ytdlp`);

const isWin = process.platform === `win32`;
const BIN_NAME = isWin ? `yt-dlp.exe` : `yt-dlp`;
const LOCAL_BIN = path.join(DATA_DIR, `bin`, BIN_NAME);

export const AUDIO_FORMAT = `bestaudio[ext=m4a]/bestaudio[ext=webm]/bestaudio`;

let bin = null; // resolved executable
let binKind = null; // "env" | "path" | "data"
let supportsJsRuntimes = false;

const STDERR_TAIL_LINES = 8;
const stderrTail = stderr => stderr.trim().split("\n").slice(-STDERR_TAIL_LINES).join(" | ");
const since = started => Date.now() - started;

// Logs how long a yt-dlp call took, or why it failed with the end of its stderr
const timed = async (what, fields, fn) => {
  const started = Date.now();
  log.debug(`${what} started`, fields);
  try {
    const result = await fn();
    log.debug(`${what} done`, { ...fields, ms: since(started) });
    return result;
  } catch (err) {
    log.warn(`${what} failed`, { ...fields, ms: since(started), exit: err.code, err, stderr: err.stderr === err.message ? undefined : err.stderr });
    throw err;
  }
};

const run = (cmd, args, { timeout = 0, onStdout } = {}) =>
  new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { windowsHide: true });
    let stdout = ``;
    let stderr = ``;
    let timer = null;
    if (timeout) timer = setTimeout(() => child.kill(), timeout);
    child.stdout.on(`data`, d => {
      stdout += d;
      onStdout?.(d);
    });
    child.stderr.on(`data`, d => (stderr += d));
    child.on(`error`, err => {
      clearTimeout(timer);
      reject(err);
    });
    child.on(`close`, code => {
      clearTimeout(timer);
      if (code === 0) resolve({ stdout, stderr });
      else {
        const lines = stderr.split("\n").filter(l => l.includes(`ERROR`));
        const err = new Error(lines.join(` `).trim() || stderr.trim().split("\n").pop() || `yt-dlp exited with ${code}`);
        err.stderr = stderrTail(stderr);
        err.code = code;
        reject(err);
      }
    });
  });

const tryVersion = async cmd => {
  try {
    const { stdout } = await run(cmd, [`--version`], { timeout: 15000 });
    return stdout.trim();
  } catch {
    return null;
  }
};

const assetName = () => {
  if (isWin) return `yt-dlp.exe`;
  if (process.platform === `darwin`) return `yt-dlp_macos`;
  return process.arch === `arm64` ? `yt-dlp_linux_aarch64` : `yt-dlp_linux`;
};

const downloadBinary = async () => {
  const url = `https://github.com/yt-dlp/yt-dlp/releases/latest/download/${assetName()}`;
  log.info(`yt-dlp not found, downloading it`, { url });
  const res = await fetch(url);
  if (!res.ok) throw new Error(`yt-dlp download failed: HTTP ${res.status}`);
  fs.mkdirSync(path.dirname(LOCAL_BIN), { recursive: true });
  const tmp = `${LOCAL_BIN}.download`;
  fs.writeFileSync(tmp, Buffer.from(await res.arrayBuffer()));
  fs.chmodSync(tmp, 0o755);
  fs.renameSync(tmp, LOCAL_BIN);
};

/** Finds yt-dlp: $YTDLP_PATH, then PATH, then data/bin (downloading it if missing). */
export const ensureYtdlp = async () => {
  if (bin) return bin;
  let version = null;
  if (process.env.YTDLP_PATH && (version = await tryVersion(process.env.YTDLP_PATH))) {
    bin = process.env.YTDLP_PATH;
    binKind = `env`;
  } else if ((version = await tryVersion(`yt-dlp`))) {
    bin = `yt-dlp`;
    binKind = `path`;
  } else {
    if (!fs.existsSync(LOCAL_BIN)) await downloadBinary();
    version = await tryVersion(LOCAL_BIN);
    if (!version) throw new Error(`Could not run downloaded yt-dlp`);
    bin = LOCAL_BIN;
    binKind = `data`;
  }
  log.info(`yt-dlp ready`, { version, from: binKind, bin });
  try {
    const { stdout } = await run(bin, [`--help`], { timeout: 15000 });
    supportsJsRuntimes = stdout.includes(`--js-runtimes`);
  } catch {
    supportsJsRuntimes = false;
  }
  return bin;
};

/** Self-update, only for the copy we manage ourselves. Fire and forget. */
// A copy we can write to (our own, or one in the user's home) can update itself; a system package can't
const canWrite = file => {
  try {
    fs.accessSync(file, fs.constants.W_OK);
    return true;
  } catch {
    return false;
  }
};

const resolveBin = name => {
  if (name.includes(path.sep)) return name;
  const dirs = (process.env.PATH || ``).split(path.delimiter);
  return dirs.map(dir => path.join(dir, name)).find(file => fs.existsSync(file)) ?? null;
};

export const updateYtdlpInBackground = () => {
  const file = binKind === `data` ? bin : bin && resolveBin(bin);
  if (!file || !canWrite(file)) return;
  run(file, [`-U`], { timeout: 120000 })
    .then(({ stdout }) => log.info(`yt-dlp update`, { result: stdout.trim().split("\n").pop() }))
    .catch(err => log.warn(`yt-dlp update failed`, { err, stderr: err.stderr }));
};

// YouTube sometimes answers "sign in to confirm you're not a bot"; a signed-in session's cookies get past it.
// YTDLP_COOKIES is a Netscape cookies.txt file, YTDLP_COOKIES_FROM_BROWSER a browser name such as "firefox".
export const cookieArgs = (env = process.env) => {
  if (env.YTDLP_COOKIES) return [`--cookies`, env.YTDLP_COOKIES];
  if (env.YTDLP_COOKIES_FROM_BROWSER) return [`--cookies-from-browser`, env.YTDLP_COOKIES_FROM_BROWSER];
  return [];
};

const baseArgs = ({ playlist = false } = {}) => {
  const args = [`--no-warnings`, playlist ? `--yes-playlist` : `--no-playlist`, `--no-colors`, ...cookieArgs()];
  // Recent yt-dlp only enables deno by default; point it at the node running this server.
  if (supportsJsRuntimes) args.push(`--js-runtimes`, `node:${process.execPath}`);
  return args;
};

/** Downloads the best single-file audio for `url` into `<dir>/<key>.<ext>`. Returns the final path. */
export const downloadAudio = async (url, dir, key) => {
  await ensureYtdlp();
  fs.mkdirSync(dir, { recursive: true });
  const { stdout } = await timed(`download`, { key, url }, () => run(
    bin,
    [
      ...baseArgs(),
      `-f`, AUDIO_FORMAT,
      `--no-simulate`,
      `--print`, `after_move:filepath`,
      `-o`, path.join(dir, `${key}.%(ext)s`),
      url
    ],
    { timeout: 10 * 60 * 1000 }
  ));
  const printed = stdout.trim().split("\n").pop()?.trim();
  if (printed && fs.existsSync(printed)) return printed;
  const found = fs.readdirSync(dir).find(f => f.startsWith(`${key}.`) && !/\.(part|ytdl)$/.test(f));
  if (!found) throw new Error(`yt-dlp finished but produced no file`);
  return path.join(dir, found);
};

/** Flat-playlist JSON listing, used for SoundCloud search (`scsearch10:query`). */
export const searchFlat = async query => {
  await ensureYtdlp();
  // The query is what someone typed, so it only goes to debug
  log.debug(`search query`, { query });
  const { stdout } = await timed(`search`, {}, () => run(bin, [...baseArgs(), `--flat-playlist`, `-J`, query], { timeout: 60000 }));
  return JSON.parse(stdout);
};

/** Title, duration and artwork for a single URL (used for custom URL tracks). */
export const fetchInfo = async url => {
  await ensureYtdlp();
  const { stdout } = await timed(`info`, { url }, () => run(bin, [...baseArgs(), `-J`, `--no-playlist`, url], { timeout: 60000 }));
  return JSON.parse(stdout);
};

/** Title and up to `limit` entries of a playlist URL, without resolving each video. */
export const fetchPlaylist = async (url, limit = 100) => {
  await ensureYtdlp();
  const { stdout } = await timed(`playlist`, { url, limit }, () => run(bin, [...baseArgs({ playlist: true }), `--flat-playlist`, `-J`, `--playlist-end`, String(limit), url], { timeout: 90000 }));
  return JSON.parse(stdout);
};
