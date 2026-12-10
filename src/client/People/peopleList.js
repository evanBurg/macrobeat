// Online first (by name), then everyone else by most recently seen
export const sortPeople = people =>
  people
    .filter(person => person.name)
    .sort((a, b) => {
      if (a.online !== b.online) return a.online ? -1 : 1;
      if (a.online) return a.name.localeCompare(b.name);
      return (b.lastSeen || 0) - (a.lastSeen || 0);
    });

// `seconds` is a unix timestamp; `now` is in milliseconds
export const lastSeenText = (seconds, now = Date.now()) => {
  if (!seconds) return "Not seen yet";
  const minutes = Math.floor((now / 1000 - seconds) / 60);
  if (minutes < 1) return "Last seen just now";
  if (minutes < 60) return `Last seen ${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `Last seen ${hours} h ago`;
  const days = Math.floor(hours / 24);
  return `Last seen ${days} ${days === 1 ? "day" : "days"} ago`;
};
