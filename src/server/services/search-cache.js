import { SEARCH_LIMIT, SEARCH_LIMIT_MAX } from "../utilities/config.js";

export const parseLimit = raw => {
  const limit = parseInt(raw, 10);
  return Number.isFinite(limit) && limit > 0 ? Math.min(limit, SEARCH_LIMIT_MAX) : SEARCH_LIMIT;
};

// In-memory results for providers with no cache of their own; failures are never kept
export const createSearchCache = ({ ttlMs = 10 * 60 * 1000, max = 200, now = Date.now } = {}) => {
  const entries = new Map();
  const inflight = new Map();

  const fresh = key => {
    const entry = entries.get(key);
    if (!entry) return null;
    if (entry.expires <= now()) {
      entries.delete(key);
      return null;
    }
    return entry;
  };

  const remember = (key, value) => {
    entries.delete(key);
    entries.set(key, { value, expires: now() + ttlMs });
    if (entries.size > max) entries.delete(entries.keys().next().value);
  };

  const run = (key, fetchValue) => {
    const entry = fresh(key);
    if (entry) return Promise.resolve(entry.value);
    if (!inflight.has(key)) {
      const pending = fetchValue()
        .then(value => {
          remember(key, value);
          return value;
        })
        .finally(() => inflight.delete(key));
      inflight.set(key, pending);
    }
    return inflight.get(key);
  };

  return { run };
};
