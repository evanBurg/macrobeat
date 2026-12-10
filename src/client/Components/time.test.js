import { describe, it, expect } from "vitest";
import { createTimeFormats } from "./time";

const { formatTime, dayLabel, formatWhen } = createTimeFormats("en-US");
const at = (month, day, hour, minute = 0, year = 2026) => new Date(year, month - 1, day, hour, minute).getTime();
// Newer ICU versions put a narrow no-break space before AM/PM
const plain = text => text.replace(/\s/g, " ");
const now = at(12, 9, 22);

describe("formatTime", () => {
  it("is 12-hour with AM and PM", () => {
    expect(plain(formatTime(at(12, 9, 21, 42)))).toBe("9:42 PM");
    expect(plain(formatTime(at(12, 9, 0, 5)))).toBe("12:05 AM");
    expect(plain(formatTime(at(12, 9, 12, 0)))).toBe("12:00 PM");
    expect(plain(formatTime(at(12, 9, 13, 30)))).toBe("1:30 PM");
  });
});

describe("dayLabel", () => {
  it("names today and yesterday", () => {
    expect(dayLabel(at(12, 9, 8), now)).toBe("Today");
    expect(dayLabel(at(12, 8, 23, 59), now)).toBe("Yesterday");
  });

  it("uses the calendar day, not 24-hour blocks", () => {
    expect(dayLabel(at(12, 8, 22, 30), at(12, 9, 0, 10))).toBe("Yesterday");
    expect(dayLabel(at(12, 9, 0, 5), at(12, 9, 23, 55))).toBe("Today");
  });

  it("uses the weekday within the last week and a date after that", () => {
    expect(dayLabel(at(12, 5, 1), now)).toBe("Sat");
    expect(dayLabel(at(12, 2, 20), now)).toBe("Dec 2");
    expect(dayLabel(at(11, 3, 20), now)).toBe("Nov 3");
  });

  it("adds the year for other years", () => {
    expect(dayLabel(at(12, 9, 20, 0, 2025), now)).toBe("Dec 9, 2025");
  });
});

describe("formatWhen", () => {
  it("joins the day and the time", () => {
    expect(plain(formatWhen(at(12, 9, 21, 42), now))).toBe("Today 9:42 PM");
    expect(plain(formatWhen(at(12, 8, 23, 5), now))).toBe("Yesterday 11:05 PM");
    expect(plain(formatWhen(at(12, 5, 1, 20), now))).toBe("Sat 1:20 AM");
    expect(plain(formatWhen(at(11, 20, 9, 0), now))).toBe("Nov 20 9:00 AM");
  });
});
