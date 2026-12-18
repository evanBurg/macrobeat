import { EventEmitter } from "node:events";
import { spawn } from "node:child_process";
import os from "node:os";
import { AudioCache } from "../models/index.js";
import { logger } from "../utilities/logger.js";

const log = logger(`cache`);

// Only turn the loudest masters down to a typical modern level: the TV can lower the volume but never raise it,
// so aiming lower (or boosting) left the whole party quieter
export const TARGET_LUFS = -10;
const MIN_GAIN_DB = -6;
const MAX_GAIN_DB = 0;

/** Gain that brings a file to the target loudness, limited so a bad measurement can't blast or mute a song. */
export const gainFor = lufs => {
  if (!Number.isFinite(lufs)) return 0;
  const gain = Math.min(MAX_GAIN_DB, Math.max(MIN_GAIN_DB, TARGET_LUFS - lufs));
  return Math.round(gain * 10) / 10;
};

/** Integrated loudness from the JSON block `loudnorm` prints on stderr, or null when it is missing or silent (-inf). */
export const parseLoudnorm = output => {
  const blocks = String(output ?? ``).match(/\{[^{}]*"input_i"[^{}]*\}/g);
  if (!blocks) return null;
  try {
    const lufs = Number(JSON.parse(blocks.at(-1)).input_i);
    return Number.isFinite(lufs) ? lufs : null;
  } catch {
    return null;
  }
};

const run = (cmd, args, { timeout }) =>
  new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { windowsHide: true });
    let stderr = ``;
    try {
      os.setPriority(child.pid, os.constants.priority.PRIORITY_BELOW_NORMAL);
    } catch {
      // priority is best effort
    }
    const timer = setTimeout(() => child.kill(), timeout);
    child.stdout.resume();
    child.stderr.on(`data`, d => (stderr += d));
    child.on(`error`, err => {
      clearTimeout(timer);
      reject(err);
    });
    child.on(`close`, code => {
      clearTimeout(timer);
      if (code === 0) resolve(stderr);
      else reject(new Error(`ffmpeg exited with ${code}`));
    });
  });

const isRunnable = async cmd => {
  try {
    await run(cmd, [`-version`], { timeout: 10000 });
    return true;
  } catch {
    return false;
  }
};

/** $FFMPEG_PATH, then ffmpeg on PATH; null when neither works. */
export const findFfmpeg = async (env = process.env, runnable = isRunnable) => {
  for (const cmd of [env.FFMPEG_PATH?.trim(), `ffmpeg`]) {
    if (cmd && (await runnable(cmd))) return cmd;
  }
  return null;
};

const analyze = async (ffmpeg, file) =>
  parseLoudnorm(await run(ffmpeg, [`-hide_banner`, `-nostats`, `-i`, file, `-vn`, `-af`, `loudnorm=print_format=json`, `-f`, `null`, `-`], { timeout: 5 * 60 * 1000 }));

/**
 * Measures cached files with ffmpeg (one at a time, low priority) and remembers the result per cache key.
 * Emits `measured` ({ key, lufs }).
 */
export class Loudness extends EventEmitter {
  constructor({ enabled = () => true, find = findFfmpeg, measure = analyze } = {}) {
    super();
    this.enabled = enabled;
    this._measure = measure;
    this.ffmpeg = null;
    this.ready = find().then(found => {
      this.ffmpeg = found;
      if (found) log.info(`ffmpeg found, volume normalization available`, { ffmpeg: found });
      else log.info(`ffmpeg not found, volume normalization is off`);
    });
    this.queued = new Set();
    this.waiting = [];
    this.running = false;
  }

  available() {
    return this.ffmpeg !== null;
  }

  /** Gain in dB for a cached key; 0 when the setting is off, ffmpeg is missing or the file isn't measured yet. */
  gainFor(key) {
    return this.available() && this.enabled() ? gainFor(AudioCache.getLoudness(key)) : 0;
  }

  /** Queue a measurement unless it's off, impossible, done or already waiting. */
  schedule(key, file) {
    if (!this.available() || !this.enabled() || this.queued.has(key) || AudioCache.getLoudness(key) !== null) return;
    this.queued.add(key);
    this.waiting.push({ key, file });
    this._drain();
  }

  scheduleUnmeasured() {
    AudioCache.unmeasured().forEach(({ id, path }) => this.schedule(id, path));
  }

  async _drain() {
    if (this.running) return;
    this.running = true;
    for (let job = this.waiting.shift(); job; job = this.waiting.shift()) {
      try {
        const lufs = await this._measure(this.ffmpeg, job.file);
        if (lufs !== null) {
          AudioCache.setLoudness(job.key, lufs);
          log.debug(`measured loudness`, { key: job.key, lufs });
          this.emit(`measured`, { key: job.key, lufs });
        }
      } catch (err) {
        log.warn(`loudness measurement failed`, { key: job.key, err });
      }
      this.queued.delete(job.key);
    }
    this.running = false;
  }
}
