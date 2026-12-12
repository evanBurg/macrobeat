// Sliding window: at most `max` hits per key within `windowMs`. Calls can pass their own `{ max, windowMs }` for limits that change at runtime.
export const createRateLimiter = ({ max: defaultMax, windowMs: defaultWindowMs, now = () => Date.now() }) => {
  const hits = new Map();

  const recent = (key, windowMs = defaultWindowMs) => {
    const cutoff = now() - windowMs;
    const list = (hits.get(key) ?? []).filter(time => time > cutoff);
    if (list.length) hits.set(key, list);
    else hits.delete(key);
    return list;
  };

  const allows = (key, { max = defaultMax, windowMs } = {}) => recent(key, windowMs).length < max;

  const hit = (key, { windowMs } = {}) => hits.set(key, [...recent(key, windowMs), now()]);

  const take = (key, rule) => {
    if (!allows(key, rule)) return false;
    hit(key, rule);
    return true;
  };

  return { allows, hit, take, reset: () => hits.clear() };
};
