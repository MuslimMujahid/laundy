import { expect, it } from "vitest";
import {
  formatNotaQuantity,
  formatNotaRupiah,
  formatNotaTime,
} from "./nota-format";

it("writes numbers as customers do", () => {
  expect(formatNotaRupiah(1_250_000)).toBe("Rp1.250.000");
  expect(formatNotaQuantity(350, "kg")).toBe("3,5 kg");
  expect(formatNotaQuantity(1205, "kg")).toBe("12,05 kg");
  expect(formatNotaQuantity(2, "piece")).toBe("2 pcs");
});

it("uses the clock of the shop", () => {
  expect(formatNotaTime("2026-08-28T17:30:00.000Z", "Asia/Jayapura")).toBe(
    "29 Agu 2026 02.30",
  );
});
