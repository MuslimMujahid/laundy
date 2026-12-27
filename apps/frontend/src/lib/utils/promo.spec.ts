import { describe, expect, it } from "vitest";
import type { Promo } from "@/lib/services/api/promos/promos.api";
import { promoOf } from "@/lib/testing/promos";
import {
  describePromoDays,
  describeTerms,
  previewDiscount,
  whyNoDiscount,
} from "./promo";

const LINES = [
  { serviceId: "washing", amountIdr: 21_050 },
  { serviceId: "bed-cover", amountIdr: 25_000 },
  { serviceId: "ironing", amountIdr: 8000 },
];

const ONLY_IRONING = [{ serviceId: "ironing", label: "Ironing" }];
const ONLY_WASHING = [{ serviceId: "washing", label: "Washing" }];
const ONLY_SHOES = [{ serviceId: "shoes", label: "Shoes" }];

// The backend has the same cases in `quote-ticket.spec.ts`.
describe("023 A5: previewDiscount", () => {
  it.each<[string, Partial<Promo>, number]>([
    // 1% of Rp21,050 is Rp210.50, and of Rp54,050 it is Rp540.50.
    ["a half up", { percent: 1, services: ONLY_WASHING }, 211],
    ["the sum once", { percent: 1 }, 541],
    ["below a half down", { percent: 3, services: ONLY_WASHING }, 632],
    ["an amount", { amountIdr: 10_000 }, 10_000],
    [
      "no more than its services",
      { amountIdr: 9000, services: ONLY_IRONING },
      8000,
    ],
    ["all of one service", { percent: 100, services: ONLY_IRONING }, 8000],
    ["at the minimum", { amountIdr: 1000, minimumIdr: 54_050 }, 1000],
    ["a rupiah below the minimum", { amountIdr: 1000, minimumIdr: 54_051 }, 0],
    [
      "the minimum of its services",
      { percent: 10, minimumIdr: 8001, services: ONLY_IRONING },
      0,
    ],
    ["a service that is not there", { percent: 10, services: ONLY_SHOES }, 0],
    ["never the whole order", { percent: 100 }, 0],
    ["an amount above the order", { amountIdr: 54_050 }, 0],
    ["all but one rupiah", { amountIdr: 54_049 }, 54_049],
  ])("takes off %s", (_, terms, discountIdr) => {
    expect(previewDiscount(promoOf(terms), LINES)).toBe(discountIdr);
  });
});

describe("whyNoDiscount", () => {
  it.each<[string | null, Partial<Promo>]>([
    [null, { percent: 10 }],
    ["None on this order", { percent: 10, services: ONLY_SHOES }],
    ["Rp5,950 short of Rp60,000", { percent: 10, minimumIdr: 60_000 }],
    [
      "Rp1,000 short of Rp9,000",
      { percent: 10, minimumIdr: 9000, services: ONLY_IRONING },
    ],
    ["The order costs too little for it", { amountIdr: 60_000 }],
  ])("says %j", (reason, terms) => {
    expect(whyNoDiscount(promoOf(terms), LINES)).toBe(reason);
  });

  it("asks for the services first", () => {
    expect(whyNoDiscount(promoOf({ percent: 10 }), [])).toBe(
      "Enter the services first",
    );
  });
});

it.each<[string, Partial<Promo>]>([
  ["10% off the whole order", { percent: 10 }],
  [
    "Rp5,000 off Ironing and Shoes, from Rp50,000",
    {
      amountIdr: 5000,
      minimumIdr: 50_000,
      services: [...ONLY_IRONING, ...ONLY_SHOES],
    },
  ],
])("describes %j", (terms, promo) => {
  expect(describeTerms(promoOf(promo))).toBe(terms);
});

it.each([
  ["Every day, until you end it", null, null],
  ["From Friday 1 January 2027", "2027-01-01", null],
  ["Until Sunday 31 January 2027", null, "2027-01-31"],
  ["January 2027", "2027-01-01", "2027-01-31"],
  ["Only on Friday 1 January 2027", "2027-01-01", "2027-01-01"],
])("describes %j", (days, firstDay, lastDay) => {
  expect(describePromoDays({ firstDay, lastDay })).toBe(days);
});
