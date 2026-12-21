// Online first (by name), then everyone else by most recently seen
import { formatWhen } from "../Components/time";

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
  return `Last seen ${formatWhen(seconds * 1000, now)}`;
};

// Who a duplicate can be merged into: same name first, since that's nearly always the one
export const mergeTargets = (people, person) => {
  const sameName = p => p.name.trim().toLowerCase() === person.name.trim().toLowerCase();
  const others = sortPeople(people.filter(p => p.id !== person.id && !p.banned));
  return [...others.filter(sameName), ...others.filter(p => !sameName(p))];
};

// Hosts, then who's here, then who's away, then banned; each group keeps sortPeople's order
export const groupPeople = people => {
  const sorted = sortPeople([...people]);
  const groups = [
    { key: "hosts", title: "Hosts", people: sorted.filter(p => !p.banned && p.role === "host") },
    { key: "here", title: "Here now", people: sorted.filter(p => !p.banned && p.role !== "host" && p.online) },
    { key: "away", title: "Away", people: sorted.filter(p => !p.banned && p.role !== "host" && !p.online) },
    { key: "banned", title: "Banned", people: sorted.filter(p => p.banned) }
  ];
  return groups.filter(group => group.people.length > 0);
};
