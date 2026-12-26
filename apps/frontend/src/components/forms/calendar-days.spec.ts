import { describe, expect, it } from "vitest";
import { getMonday, toDays, toMonths } from "./calendar-days";

describe("the calendar", () => {
  it.each([
    ["2026-12-28", "2026-12-28"],
    ["2026-12-26", "2026-12-21"],
    // Sunday ends the week, also across two years.
    ["2027-01-03", "2026-12-28"],
  ])("starts the week of %s on Monday %s", (day, monday) => {
    expect(getMonday(day)).toBe(monday);
  });

  it("goes on into the next month and year", () => {
    const days = toDays("2026-12-31", 2);

    expect(days.map(({ date, name }) => [date, name])).toEqual([
      ["2026-12-31", "Thursday 31 December 2026"],
      ["2027-01-01", "Friday 1 January 2027"],
    ]);

    expect(toMonths(days)).toBe("December 2026 and January 2027");
  });
});
