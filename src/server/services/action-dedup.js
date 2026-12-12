/** Remembers recent client action ids per person, so a retried action whose ack was lost doesn't run twice. */
export const createActionDedup = ({ limit = 200, ttlMs = 2 * 60 * 1000, now = Date.now } = {}) => {
  const seen = new Map();

  const prune = (ids, time) => {
    for (const [id, at] of ids) {
      if (time - at <= ttlMs && ids.size <= limit) break;
      ids.delete(id);
    }
  };

  return {
    // True the first time an id is seen for this person; false for a repeat
    claim: (userId, actionId) => {
      if (typeof actionId !== `string` || !actionId) return true;
      const time = now();
      const ids = seen.get(userId) || new Map();
      seen.set(userId, ids);
      prune(ids, time);
      if (ids.has(actionId)) return false;
      ids.set(actionId, time);
      return true;
    },
    forget: userId => seen.delete(userId)
  };
};
