// Days are YYYY-MM-DD in the server's local time

const pad = n => String(n).padStart(2, `0`);

export const dayKey = ms => {
  const d = new Date(ms);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

// Local midnight in ms, or null when the text isn't a real calendar day
export const dayStart = key => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(typeof key === `string` ? key : ``);
  if (!match) return null;
  const [y, m, d] = match.slice(1).map(Number);
  const date = new Date(y, m - 1, d);
  return date.getFullYear() === y && date.getMonth() === m - 1 && date.getDate() === d ? date.getTime() : null;
};

export const daysAgoStart = (now, days) => {
  const d = new Date(now);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() - days).getTime();
};

export const dayEnd = start => {
  const d = new Date(start);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime();
};

export const dayLabel = (start, withYear = false) => {
  const label = new Date(start).toLocaleDateString(`en-US`, { weekday: `short`, month: `short`, day: `numeric` });
  return withYear ? `${label} ${new Date(start).getFullYear()}` : label;
};
