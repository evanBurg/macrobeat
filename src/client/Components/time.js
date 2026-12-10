// Every clock time in the UI goes through here: the device's local time, 12-hour
export const createTimeFormats = locale => {
  const clock = new Intl.DateTimeFormat(locale, { hour: "numeric", minute: "2-digit", hour12: true });
  const weekday = new Intl.DateTimeFormat(locale, { weekday: "short" });
  const date = new Intl.DateTimeFormat(locale, { month: "short", day: "numeric" });
  const dateWithYear = new Intl.DateTimeFormat(locale, { month: "short", day: "numeric", year: "numeric" });

  const startOfDay = ms => {
    const d = new Date(ms);
    return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  };

  // Calendar days apart, so late-night plays still count as "yesterday"
  const daysAgo = (ms, now) => Math.round((startOfDay(now) - startOfDay(ms)) / 86400000);

  const formatTime = ms => clock.format(ms);

  // Today, Yesterday, a weekday for the rest of the week, then a date
  const dayLabel = (ms, now = Date.now()) => {
    const days = daysAgo(ms, now);
    if (days === 0) return "Today";
    if (days === 1) return "Yesterday";
    if (days > 1 && days < 7) return weekday.format(ms);
    return (new Date(ms).getFullYear() === new Date(now).getFullYear() ? date : dateWithYear).format(ms);
  };

  const formatWhen = (ms, now = Date.now()) => `${dayLabel(ms, now)} ${formatTime(ms)}`;

  return { formatTime, dayLabel, formatWhen };
};

export const { formatTime, dayLabel, formatWhen } = createTimeFormats(undefined);
