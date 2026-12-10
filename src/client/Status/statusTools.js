export const STATUS_MAX = 40;

export const isActive = (status, now = Date.now()) => !!status && status.expiresAt > now;

// The list from /api/statuses, keyed by user
export const byUser = list => Object.fromEntries((list || []).map(({ userId, ...status }) => [userId, status]));

export const withoutExpired = (statuses, now = Date.now()) => {
  const live = Object.entries(statuses).filter(([, status]) => isActive(status, now));
  return live.length === Object.keys(statuses).length ? statuses : Object.fromEntries(live);
};

export const clipStatus = text => [...text].slice(0, STATUS_MAX).join("");

export const charLength = text => [...text].length;
