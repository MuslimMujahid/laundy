import { describe, expect, it } from "vitest";
import {
  describeLateness,
  describePast,
  describeDayAndTime,
  describeShopDay,
  formatShopDate,
  formatShopTime,
  getZonePlace,
  instantToShopTime,
  shopDateFromNow,
  shopTimeToInstant,
} from "./shop-time";

describe("shopTimeToInstant", () => {
  it("reads the time on the shop's clock", () => {
    // Jakarta is 7 hours ahead of UTC.
    expect(shopTimeToInstant("2026-12-28T14:00", "Asia/Jakarta")).toEqual(
      new Date("2026-12-28T07:00:00Z"),
    );
  });

  it("uses the offset in force at that time", () => {
    // New York moves from UTC-5 to UTC-4 on 8 March 2026 at 02:00.
    expect(shopTimeToInstant("2026-03-08T01:30", "America/New_York")).toEqual(
      new Date("2026-03-08T06:30:00Z"),
    );

    expect(shopTimeToInstant("2026-03-08T03:30", "America/New_York")).toEqual(
      new Date("2026-03-08T07:30:00Z"),
    );
  });

  it("refuses a time the shop's clock skips", () => {
    expect(
      shopTimeToInstant("2026-03-08T02:30", "America/New_York"),
    ).toBeNull();
  });

  it("refuses an incomplete time", () => {
    expect(shopTimeToInstant("", "Asia/Jakarta")).toBeNull();
  });
});

describe("formatShopTime", () => {
  it("shows the shop's date and time", () => {
    expect(formatShopTime("2026-12-28T07:00:00.000Z", "Asia/Jakarta")).toBe(
      "28 December 2026, 14:00",
    );
  });
});

describe("instantToShopTime", () => {
  it.each([
    ["2026-12-28T07:00:00.000Z", "Asia/Jakarta", "2026-12-28T14:00"],
    ["2026-12-31T17:30:00.000Z", "Asia/Jayapura", "2027-01-01T02:30"],
    ["2026-07-01T12:00:59.999Z", "Europe/Amsterdam", "2026-07-01T14:00"],
  ])("shows %s on the clock in %s as %s", (instant, timeZone, expected) => {
    expect(instantToShopTime(instant, timeZone)).toBe(expected);
  });
});

/** Saturday 26 December 2026, 14:00 on the shop's clock. */
const NOW = Date.parse("2026-12-26T07:00:00Z");
const ZONE = "Asia/Jakarta";

describe("describeShopDay", () => {
  it.each([
    ["2026-12-25T16:59:00Z", "Yesterday"],
    ["2026-12-25T17:00:00Z", "Today"],
    ["2026-12-26T16:59:00Z", "Today"],
    ["2026-12-26T17:00:00Z", "Tomorrow"],
    ["2026-12-28T07:00:00Z", "Monday"],
    ["2026-12-31T17:00:00Z", "Friday"],
    // A week ahead, "Saturday" could also mean today.
    ["2027-01-02T07:00:00Z", "2 January 2027"],
    ["2026-12-20T07:00:00Z", "20 December"],
  ])("calls %s %s", (instant, expected) => {
    expect(describeShopDay(instant, ZONE, NOW)).toBe(expected);
  });
});

describe("a time inside a sentence", () => {
  it.each([
    ["2026-12-27T10:00:00Z", "tomorrow, 17:00"],
    ["2026-12-29T07:30:00Z", "Tuesday 29 December, 14:30"],
    ["2027-01-04T07:30:00Z", "Monday 4 January 2027, 14:30"],
  ])("promises %s for %s", (instant, expected) => {
    expect(describeDayAndTime(instant, ZONE, NOW)).toBe(expected);
  });

  it.each([
    ["2026-12-26T04:48:00Z", "at 11:48"],
    ["2026-12-25T04:48:00Z", "on 25 December 2026, 11:48"],
  ])("says that %s was %s", (instant, expected) => {
    expect(describePast(instant, ZONE, NOW)).toBe(expected);
  });
});

describe("describeLateness", () => {
  it.each([
    [-1, "Late"],
    [59_999, "Late"],
    [Infinity, "Late"],
    [60_000, "1 min late"],
    [2 * 3_600_000 + 52 * 60_000, "2 h 52 min late"],
    [3 * 3_600_000, "3 h late"],
    [24 * 3_600_000, "1 day late"],
    [3.9 * 24 * 3_600_000, "3 days late"],
  ])("describes %d ms as %s", (lateMs, expected) => {
    expect(describeLateness(lateMs)).toBe(expected);
  });
});

describe("the shop's calendar", () => {
  it("counts days on the shop's clock, not on the computer's", () => {
    // 26 December in UTC, but already 27 December in the shop.
    const lateEvening = Date.parse("2026-12-26T17:30:00Z");

    expect(shopDateFromNow(0, ZONE, lateEvening)).toBe("2026-12-27");
    expect(shopDateFromNow(5, ZONE, lateEvening)).toBe("2027-01-01");
  });

  it("names a day in full, and the place of the time zone", () => {
    expect(formatShopDate(NOW, ZONE)).toBe("Saturday 26 December");

    expect(formatShopDate(NOW, ZONE, { withYear: true })).toBe(
      "Saturday 26 December 2026",
    );

    expect(getZonePlace("America/New_York")).toBe("New York");
  });
});
