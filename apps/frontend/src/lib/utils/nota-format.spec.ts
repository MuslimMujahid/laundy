import { afterEach, describe, expect, it } from "vitest";
import { showLanguage } from "@/lib/i18n";
import {
  formatNotaRupiah,
  formatNotaTime,
  formatPickupTime,
} from "./nota-format";

const NIGHT = "2026-08-28T17:30:00.000Z";

afterEach(() => showLanguage("en"));

describe.each([
  ["en", "Rp1,250,000", "-Rp5,400", "29 Aug 2026 02:30", "Sat 29 Aug 02:30"],
  ["id", "Rp1.250.000", "-Rp5.400", "29 Agu 2026 02.30", "Sab, 29 Agu 02.30"],
] as const)("on paper in %s", (language, price, discount, time, pickup) => {
  it("writes amounts with a minus that every printer has", () => {
    showLanguage(language);
    expect(formatNotaRupiah(1_250_000)).toBe(price);
    expect(formatNotaRupiah(-5400)).toBe(discount);
  });

  it("uses the clock of the shop", () => {
    showLanguage(language);
    expect(formatNotaTime(NIGHT, "Asia/Jayapura")).toBe(time);
    expect(formatPickupTime(NIGHT, "Asia/Jayapura")).toBe(pickup);
  });
});
