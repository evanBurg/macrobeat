import { USER_AGENT } from "./config.js";
import { logger } from "./logger.js";

const log = logger(`search`);

export class CooldownError extends Error {
  constructor(name, seconds, reason) {
    super(reason ? `${name} is unavailable: ${reason}` : `${name} is rate limited, retrying in ${seconds}s`);
    this.name = `CooldownError`;
    this.seconds = seconds;
  }
}

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

const retryAfterSeconds = header => {
  const value = Number(header);
  if (Number.isFinite(value) && value > 0) return Math.ceil(value);
  const date = Date.parse(header);
  return Number.isNaN(date) ? 1 : Math.max(Math.ceil((date - Date.now()) / 1000), 1);
};

/**
 * Limits how hard one provider is hit: `concurrency` calls at once, `minIntervalMs` between call starts,
 * a shared cooldown (429 + Retry-After, or set by hand), and identical in-flight lookups share one promise.
 */
export const createRequestGate = ({ name, concurrency = 2, minIntervalMs = 0, timeoutMs = 10000 }) => {
  let cooldownUntil = 0;
  let reason = null;
  let active = 0;
  let calls = 0;
  let nextStart = 0;
  const waiting = [];
  const inflight = new Map();

  const cooldownLeft = () => Math.ceil((cooldownUntil - Date.now()) / 1000);

  const check = () => {
    const left = cooldownLeft();
    if (left > 0) throw new CooldownError(name, left, reason);
  };

  const acquire = () => {
    if (active < concurrency) {
      active += 1;
      return Promise.resolve();
    }
    return new Promise(resolve => waiting.push(resolve));
  };

  const release = () => {
    const next = waiting.shift();
    if (next) next();
    else active -= 1;
  };

  const cooldown = (seconds, why = null) => {
    cooldownUntil = Date.now() + seconds * 1000;
    reason = why;
  };

  const run = async fn => {
    check();
    await acquire();
    try {
      check();
      const wait = Math.max(nextStart, Date.now()) - Date.now();
      nextStart = Date.now() + wait + minIntervalMs;
      if (wait > 0) await sleep(wait);
      calls += 1;
      log.debug(`api call`, { api: name, calls, waitedMs: wait > 0 ? wait : undefined });
      return await fn();
    } finally {
      release();
    }
  };

  // Returns the response; a 429 starts the cooldown and throws
  const fetchGated = (url, options = {}) =>
    run(async () => {
      const res = await fetch(url, {
        signal: AbortSignal.timeout(timeoutMs),
        ...options,
        headers: { "User-Agent": USER_AGENT, ...options.headers }
      });
      if (res.status === 429) {
        const seconds = retryAfterSeconds(res.headers.get(`Retry-After`));
        cooldown(seconds);
        log.warn(`rate limited, pausing`, { api: name, seconds });
        throw new CooldownError(name, seconds);
      }
      return res;
    });

  const json = async (url, options) => {
    const res = await fetchGated(url, options);
    if (!res.ok) throw new Error(`${name} request failed: ${res.status}`);
    return res.json();
  };

  const dedupe = (key, fn) => {
    if (!inflight.has(key)) inflight.set(key, fn().finally(() => inflight.delete(key)));
    return inflight.get(key);
  };

  return {
    run,
    fetch: fetchGated,
    json,
    dedupe,
    check,
    cooldown,
    status: () => ({ cooldownS: Math.max(cooldownLeft(), 0), reason: cooldownLeft() > 0 ? reason : null }),
    get calls() {
      return calls;
    }
  };
};
