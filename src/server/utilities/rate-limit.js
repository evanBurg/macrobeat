// Sliding window: at most `max` hits per key within `windowMs`
export const createRateLimiter = ({ max, windowMs, now = () => Date.now() }) => {
  const hits = new Map();

  const recent = key => {
    const cutoff = now() - windowMs;
    const list = (hits.get(key) ?? []).filter(time => time > cutoff);
    if (list.length) hits.set(key, list);
    else hits.delete(key);
    return list;
  };

  const allows = key => recent(key).length < max;

  const hit = key => hits.set(key, [...recent(key), now()]);

  const take = key => {
    if (!allows(key)) return false;
    hit(key);
    return true;
  };

  return { allows, hit, take, reset: () => hits.clear() };
};
