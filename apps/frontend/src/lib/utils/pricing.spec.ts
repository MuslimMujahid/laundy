import { describe, expect, it } from "vitest";
import {
  formatQuantity,
  formatRupiah,
  parseFee,
  parsePrice,
  parseQuantity,
  previewAmount,
  toQuantityText,
} from "./pricing";

describe("parseQuantity", () => {
  it.each([
    ["3", 300],
    ["2.5", 250],
    // The keys of a phone in Indonesian only have a comma.
    ["2,5", 250],
    // 1.15 * 100 is 114.99999999999999 as a number.
    ["1.15", 115],
    ["0.01", 1],
    [" 3 ", 300],
  ])("reads %j kg as %d hundredths", (text, quantity) => {
    expect(parseQuantity(text, "kg")).toBe(quantity);
  });

  it.each([
    "",
    "0",
    "0.00",
    "-1",
    "3.005",
    "2,555",
    "1.500",
    "1,500",
    "1.0,5",
    "1e2",
    ".5",
    "abc",
  ])("refuses %j kg", (text) => {
    expect(parseQuantity(text, "kg")).toBeNull();
  });

  it("reads whole pieces only", () => {
    expect(parseQuantity("2", "piece")).toBe(2);
    expect(parseQuantity("1.5", "piece")).toBeNull();
    expect(parseQuantity("1.0", "piece")).toBeNull();
    expect(parseQuantity("0", "piece")).toBeNull();
  });
});

describe("previewAmount", () => {
  it("rounds weight half up and multiplies pieces", () => {
    const service = { serviceId: "1", label: "" };

    // 0.01 kg at Rp7,050 is Rp70.50.
    expect(previewAmount(1, { ...service, unit: "kg", amountIdr: 7050 })).toBe(
      71,
    );

    expect(
      previewAmount(2, { ...service, unit: "piece", amountIdr: 25_000 }),
    ).toBe(50_000);
  });
});

describe("formatting", () => {
  it("writes money and quantities as the PRD does", () => {
    expect(formatRupiah(54_000)).toBe("Rp54,000");
    expect(formatQuantity(300, "kg")).toBe("3 kg");
    expect(formatQuantity(1, "kg")).toBe("0.01 kg");
    expect(formatQuantity(1, "piece")).toBe("1 piece");
    expect(formatQuantity(2, "piece")).toBe("2 pieces");
  });
});

describe("toQuantityText", () => {
  it.each([1, 29, 57, 100, 115, 250, 1009, 123_456])(
    "gives text that reads back as %i hundredths of a kilogram",
    (quantity) => {
      expect(parseQuantity(toQuantityText(quantity, "kg"), "kg")).toBe(
        quantity,
      );
    },
  );

  it("shows pieces as they are", () => {
    expect(toQuantityText(2, "piece")).toBe("2");
  });
});

describe("parsePrice", () => {
  it.each([
    ["1", 1],
    ["7000", 7000],
    [" 7.000 ", 7000],
    ["7,000", 7000],
    ["10.000.000", 10_000_000],
  ])("reads %o as %o rupiah", (text, amountIdr) => {
    expect(parsePrice(text)).toBe(amountIdr);
  });

  it.each([
    "",
    "0",
    "-5",
    "7.5",
    "7.00",
    "7.0000",
    "1e3",
    "10000001",
    "Rp7000",
  ])("refuses %o", (text) => {
    expect(parsePrice(text)).toBeNull();
  });
});

describe("parseFee", () => {
  it.each([
    ["0", 0],
    [" 000 ", 0],
    ["10.000", 10_000],
    ["1000000", 1_000_000],
  ])("reads %o as %o rupiah, because a delivery can be free", (text, fee) => {
    expect(parseFee(text)).toBe(fee);
  });

  it.each(["", " ", "-1", "0.5", "1000001"])("refuses %o", (text) => {
    expect(parseFee(text)).toBeNull();
  });
});
