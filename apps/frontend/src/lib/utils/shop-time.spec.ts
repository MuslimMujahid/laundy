import { describe, expect, it } from "vitest";
import { formatShopTime, shopTimeToInstant } from "./shop-time";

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
