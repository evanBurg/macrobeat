export const NIGHT_GAP_MS = 3 * 60 * 60 * 1000;

const partOfDay = hour => (hour >= 5 && hour < 12 ? "morning" : hour >= 12 && hour < 17 ? "afternoon" : hour >= 17 && hour < 21 ? "evening" : "night");

// Small hours still belong to the night that started the evening before
const nightLabel = (first, last) => {
  const mid = new Date((first + last) / 2);
  const part = partOfDay(mid.getHours());
  const day = part === "night" && mid.getHours() < 5 ? new Date(mid.getTime() - 5 * 3600 * 1000) : mid;
  return `${day.toLocaleDateString([], { weekday: "long" })} ${part}`;
};

// Plays (newest first) become groups, starting a new one whenever the gap to the previous play is over three hours
export const groupNights = (items, gap = NIGHT_GAP_MS) => {
  const groups = [];
  items.forEach(item => {
    const current = groups[groups.length - 1];
    if (current && current.oldest - item.startedAt <= gap) {
      current.items.push(item);
      current.oldest = item.startedAt;
    } else {
      groups.push({ key: item.id, newest: item.startedAt, oldest: item.startedAt, items: [item] });
    }
  });
  return groups.map(group => ({
    key: group.key,
    title: nightLabel(group.oldest, group.newest),
    date: new Date(group.newest).toLocaleDateString([], { month: "short", day: "numeric" }),
    items: group.items
  }));
};
