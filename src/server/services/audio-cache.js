import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { AudioCache as AudioCacheModel } from "../models/index.js";
import { AUDIO_CACHE_MB, DATA_DIR } from "../utilities/config.js";
import { log, isHttpUrl } from "../utilities/util.js";
import { downloadAudio } from "./ytdlp.js";

const MAX_PARALLEL = 2;

/**
 * Turns a track into a yt-dlp-downloadable URL. One resolver per track Type.
 * Spotify has none yet: a later phase registers one that maps the track to a YouTube video.
 */
export const defaultResolvers = {
  youtube: track => `https://www.youtube.com/watch?v=${track.ID}`,
  soundcloud: track => track.ID,
  bandcamp: track => track.ID,
  url: track => {
    if (!isHttpUrl(track.ID)) throw new Error(`Only http(s) URLs can be played`);
    return track.ID;
  }
};

export class AudioCache {
  constructor({ dir = path.join(DATA_DIR, `cache`), maxBytes = AUDIO_CACHE_MB * 1024 * 1024, download = downloadAudio } = {}) {
    this.dir = dir;
    this.maxBytes = maxBytes;
    this.download = download;
    this.resolvers = { ...defaultResolvers };
    this.inflight = new Map(); // key -> Promise<entry>
    this.pinned = new Set();
    this.waiting = [];
    this.active = 0;
    fs.mkdirSync(dir, { recursive: true });
  }

  registerResolver(type, fn) {
    this.resolvers[type] = fn;
  }

  /** Resolve a track to `{ key, url }`. Throws if the source can't be played. */
  async resolve(track) {
    const resolver = this.resolvers[track.Type];
    if (!resolver) throw new Error(`${track.Type} tracks can't be played yet`);
    const url = await resolver(track);
    if (!url) throw new Error(`Could not find audio for "${track.Name}"`);
    const key = crypto.createHash(`sha1`).update(url).digest(`hex`).slice(0, 20);
    return { key, url };
  }

  _slot() {
    if (this.active < MAX_PARALLEL) {
      this.active += 1;
      return Promise.resolve();
    }
    return new Promise(res => this.waiting.push(res));
  }

  _release() {
    const next = this.waiting.shift();
    if (next) next();
    else this.active -= 1;
  }

  /** Cached file for key, or null. Touches LRU time. */
  lookup(key) {
    const row = AudioCacheModel.get(key);
    if (!row) return null;
    if (!fs.existsSync(row.path)) {
      AudioCacheModel.remove(key);
      return null;
    }
    AudioCacheModel.touch(key);
    return row;
  }

  /** Make sure the audio for a track is on disk. Concurrent calls for one key share one download. */
  async ensure(track) {
    const { key, url } = await this.resolve(track);
    const hit = this.lookup(key);
    if (hit) return { key, path: hit.path };
    let p = this.inflight.get(key);
    if (!p) {
      p = (async () => {
        await this._slot();
        try {
          log(`caching ${track.Type}:${track.Name}`);
          const file = await this.download(url, this.dir, key);
          AudioCacheModel.put(key, file, fs.statSync(file).size);
          this.evict();
          return { key, path: file };
        } finally {
          this._release();
          this.inflight.delete(key);
        }
      })();
      this.inflight.set(key, p);
    }
    return p;
  }

  /** Fire-and-forget warmup; failures are only logged. */
  prefetch(tracks) {
    for (const track of tracks) {
      this.ensure(track).catch(err => log(`prefetch failed for ${track.Name}: ${err.message}`));
    }
  }

  /** Keys that must survive eviction (current + upcoming). */
  setPinned(keys) {
    this.pinned = new Set(keys);
  }

  evict() {
    const rows = AudioCacheModel.all(); // oldest first
    let total = rows.reduce((n, r) => n + r.bytes, 0);
    for (const row of rows) {
      if (total <= this.maxBytes) break;
      if (this.pinned.has(row.id) || this.inflight.has(row.id)) continue;
      fs.rmSync(row.path, { force: true });
      AudioCacheModel.remove(row.id);
      total -= row.bytes;
      log(`evicted cached audio ${row.id}`);
    }
  }
}
