const TTL_MS = 10 * 60 * 1000;
const MAX_ENTRIES = 40;

// Results per platform and query, so flipping back to a platform shows its list at once
export const createResultCache = (now = Date.now) => {
  const entries = new Map();
  const keyOf = (platform, query) => `${platform}|${query.trim().toLowerCase()}`;

  return {
    get(platform, query) {
      const key = keyOf(platform, query);
      const entry = entries.get(key);
      if (!entry) return null;
      if (entry.expires <= now()) {
        entries.delete(key);
        return null;
      }
      return entry.results;
    },
    set(platform, query, results) {
      const key = keyOf(platform, query);
      entries.delete(key);
      entries.set(key, { results, expires: now() + TTL_MS });
      if (entries.size > MAX_ENTRIES) entries.delete(entries.keys().next().value);
    }
  };
};
