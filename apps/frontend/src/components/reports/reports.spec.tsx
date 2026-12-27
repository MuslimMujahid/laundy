import { onlineManager } from "@tanstack/react-query";
import { act, fireEvent, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { ShopReport } from "@/lib/services/api/reports/reports.api";
import type { ShopSession } from "@/lib/services/api/shop/shop.api";
import {
  createFakeApi,
  ok,
  refused,
  shopSession,
} from "@/lib/testing/fake-api";
import { press, renderPage, type } from "@/lib/testing/render-page";
import { settle } from "@/lib/testing/settle";
import { describeRange } from "@/lib/utils/day-range";
import { toBuckets } from "./money-buckets";
import {
  describeChange,
  reportSearchSchema,
  type ReportSearch,
} from "./report-period";
import { Reports } from "./reports";

const api = createFakeApi();
const REPORT = "GET /reports";

const NONE = { count: 0, amountIdr: 0 };
const NO_ORDERS = { count: 0, valueIdr: 0 };

const DECEMBER: ShopReport = {
  takenAt: "2026-12-26T07:30:00.000Z",
  today: "2026-12-26",
  from: "2026-12-01",
  to: "2026-12-31",
  previous: { from: "2026-11-01", to: "2026-11-26" },
  money: {
    received: { count: 3, amountIdr: 108_000 },
    refunded: { count: 1, amountIdr: 20_000 },
    previous: { received: { count: 2, amountIdr: 100_000 }, refunded: NONE },
    methods: [
      {
        method: "cash",
        received: { count: 3, amountIdr: 108_000 },
        refunded: { count: 1, amountIdr: 20_000 },
      },
    ],
    days: [
      {
        day: "2026-12-02",
        received: { count: 1, amountIdr: 28_000 },
        refunded: NONE,
      },
      {
        day: "2026-12-26",
        received: { count: 2, amountIdr: 80_000 },
        refunded: { count: 1, amountIdr: 20_000 },
      },
    ],
  },
  orders: {
    count: 5,
    valueIdr: 200_000,
    previous: { count: 0, valueIdr: 0 },
    cancelled: { count: 1, valueIdr: 20_000 },
    services: [
      {
        serviceId: "wash",
        label: "Cuci Setrika",
        unit: "kg",
        count: 4,
        quantity: 1250,
        amountIdr: 150_000,
      },
    ],
    discounts: { count: 0, amountIdr: 0, promos: [] },
    fees: { count: 0, amountIdr: 0, names: [] },
  },
  unpaid: {
    total: { count: 120, valueIdr: 900_000 },
    ready: { count: 1, valueIdr: 30_000 },
    ages: {
      upTo7: { count: 119, valueIdr: 870_000 },
      upTo30: NO_ORDERS,
      older: { count: 1, valueIdr: 30_000 },
    },
    tickets: [
      {
        reference: "W-0001",
        totalIdr: 30_000,
        intakeAt: "2026-11-20T03:00:00.000Z",
        ageDays: 36,
        isReady: true,
        isUnchecked: false,
      },
    ],
  },
  promises: {
    inTime: 3,
    late: 1,
    open: 1,
    unknown: 0,
    changed: 1,
    averageLateMs: 3 * 60 * 60_000,
    tickets: [
      {
        reference: "W-0002",
        promisedAt: "2026-12-20T03:00:00.000Z",
        readyAt: "2026-12-20T06:00:00.000Z",
      },
    ],
  },
  deliveries: { inTime: 0, late: 0, open: 0, unknown: 0, tickets: [] },
  notes: {
    count: 1,
    staff: [
      {
        membershipId: "budi",
        staffName: "Budi",
        cancellations: 1,
        refundedIdr: 20_000,
        corrections: 0,
        missingPhotos: 0,
        discounts: 0,
        discountIdr: 0,
        deliveries: 0,
      },
    ],
    items: [
      {
        actionId: "c1",
        kind: "cancellation",
        reference: "W-0003",
        membershipId: "budi",
        staffName: "Budi",
        notedAt: "2026-12-26T04:00:00.000Z",
        reason: "Changed their mind",
        amountIdr: 20_000,
        beforeIdr: null,
      },
    ],
  },
};

const text = (name: string) =>
  screen.getByRole("region", { name }).textContent?.replace(/\s+/g, " ").trim();

const href = (name: string) =>
  screen.queryByRole("link", { name })?.getAttribute("href");

const open = (search: ReportSearch = {}, changes?: Partial<ShopSession>) =>
  renderPage(() => <Reports session={shopSession(changes)} search={search} />);

beforeEach(() => {
  api.on[REPORT] = ok(DECEMBER);
});

afterEach(() => act(() => onlineManager.setOnline(true)));

describe("023 A10: the period", () => {
  it("is this month at first, and nothing comes after it", async () => {
    await open();

    expect(screen.getByText("This month, December 2026")).toBeTruthy();
    expect(href("Previous month")).toBe("/reports?day=2026-11-30");
    expect(href("Next month")).toBeUndefined();
    expect(href("Week")).toBe("/reports?period=week");

    expect(href("Dates")).toBe(
      "/reports?period=custom&from=2026-12-01&to=2026-12-31",
    );
  });

  it("leads from an earlier week to the ones around it", async () => {
    api.on[REPORT] = ok({
      ...DECEMBER,
      from: "2026-12-07",
      to: "2026-12-13",
    });

    await open({ period: "week", day: "2026-12-09" });

    expect(screen.getByText("7–13 December 2026")).toBeTruthy();
    expect(href("Previous week")).toBe("/reports?period=week&day=2026-12-06");
    expect(href("Next week")).toBe("/reports?period=week&day=2026-12-14");
    expect(href("This week")).toBe("/reports?period=week");
    expect(href("Month")).toBe("/reports?day=2026-12-07");
  });

  it("has the short address for the week that is running", async () => {
    api.on[REPORT] = ok({
      ...DECEMBER,
      from: "2026-12-14",
      to: "2026-12-20",
    });

    await open({ period: "week", day: "2026-12-14" });

    expect(href("Next week")).toBe("/reports?period=week");
    expect(href("This week")).toBeUndefined();
  });

  it("says what is wrong with chosen dates", async () => {
    await open({ period: "custom", from: "2026-12-01", to: "2026-12-31" });
    type("Last day", "2026-11-30");
    await press("Show these days");

    expect(screen.getByRole("alert").textContent).toBe(
      "This is before the first day",
    );

    type("Last day", "2027-12-02");
    await press("Show these days");
    expect(screen.getByRole("alert").textContent).toBe("Choose at most a year");
  });

  it.each([
    [{ period: "year" }, {}],
    [{ period: "custom" }, {}],
    [{ period: "custom", from: "2026-12-02", to: "2026-12-01" }, {}],
    [{ period: "custom", from: "2025-12-01", to: "2026-12-02" }, {}],
    [{ period: "day", day: "2026-02-30" }, { period: "day" }],
    [
      { period: "custom", from: "2025-12-01", to: "2026-12-01" },
      { period: "custom", from: "2025-12-01", to: "2026-12-01" },
    ],
  ])("reads %j in the address as %j", (address, search) => {
    expect(
      JSON.parse(JSON.stringify(reportSearchSchema.parse(address))),
    ).toEqual(search);
  });
});

describe("023 A11: money per day", () => {
  const readout = () => screen.queryByText(/^Highest on/);
  const bar = (name: RegExp) => screen.getByRole("button", { name });

  it("shows a day when it is pointed at or reached with the keyboard", async () => {
    await open();

    expect(readout()?.textContent).toBe(
      "Highest on Saturday 26 December: Rp80,000, Rp20,000 given back",
    );

    fireEvent.pointerEnter(bar(/^Wednesday 2 December/));
    expect(screen.getByText("Wednesday 2 December: Rp28,000")).toBeTruthy();

    const highest = bar(/^Saturday 26 December/);

    act(() => highest.focus());
    fireEvent.keyDown(highest, { key: "ArrowLeft" });
    expect(document.activeElement).toBe(bar(/^Friday 25 December/));
    expect(screen.getByText("Friday 25 December: Rp0")).toBeTruthy();
  });

  it("is also a table, of the days with money", async () => {
    await open();

    const rows = within(screen.getByRole("table"))
      .getAllByRole("row")
      .map(({ children }) => [...children].map((cell) => cell.textContent));

    expect(rows).toEqual([
      ["Day", "Received", "Given back"],
      ["Wednesday 2 December", "Rp28,000", "–"],
      ["Saturday 26 December", "Rp80,000", "Rp20,000"],
    ]);
  });

  it("adds a long period up by month", () => {
    const { unit, buckets } = toBuckets({
      ...DECEMBER,
      from: "2026-10-15",
      to: "2027-01-10",
    });

    expect(unit).toBe("month");

    expect(buckets.map(({ name, receivedIdr }) => [name, receivedIdr])).toEqual(
      [
        ["October 2026", 0],
        ["November 2026", 0],
        ["December 2026", 108_000],
        ["January 2027", 0],
      ],
    );
  });
});

it("answers the five questions", async () => {
  await open();

  expect(text("Money received")).toContain(
    "Rp108,000Rp20,000 given back, Rp88,000 left 3 payments. 8% more than 1–26 November.",
  );

  expect(text("What customers brought")).toContain(
    "5 ordersWorth Rp200,000Nothing in the period before (1–26 November)",
  );

  expect(text("What customers brought")).toContain(
    "Cuci Setrika 12.5 kg in 4 orders Rp150,000",
  );

  expect(text("What customers brought")).toContain("1 order cancelled");

  expect(text("Still to be paid")).toContain(
    "120 orders. 1 of them ready to collect, worth Rp30,000.",
  );

  expect(text("Still to be paid")).toContain("The oldest 1 of 120");

  expect(text("Ready when promised")).toContain("3 of 4On average: 3 h late");

  expect(text("To look into")).toContain(
    "Budi 1 cancelled (Rp20,000 given back)",
  );

  expect(text("To look into")).toContain("Reason: Changed their mind");
  expect(href("W-0003")).toBe("/tickets/W-0003");
  expect(document.body.textContent).not.toMatch(/profit/i);
});

it("keeps reasons and orders at the shop", async () => {
  const [note] = DECEMBER.notes.items;

  api.on[REPORT] = ok({
    ...DECEMBER,
    notes: { ...DECEMBER.notes, items: [{ ...note, reason: null }] },
  });

  await open({}, { context: "remote" });
  expect(text("To look into")).toContain("only shown at the shop");
  expect(text("To look into")).not.toContain("Reason:");
  expect(href("W-0003")).toBeUndefined();
});

describe("024 A11: discounts", () => {
  it("are apart from the services, for each promo and staff member", async () => {
    const { orders, notes } = DECEMBER;

    api.on[REPORT] = ok({
      ...DECEMBER,
      orders: {
        ...orders,
        discounts: {
          count: 3,
          amountIdr: 15_000,
          promos: [
            { promoId: "bed", name: "Bed week", count: 1, amountIdr: 9000 },
            {
              promoId: "jan",
              name: "Promo Januari",
              count: 2,
              amountIdr: 6000,
            },
          ],
        },
      },
      notes: {
        count: 2,
        staff: notes.staff.map((person) => ({
          ...person,
          discounts: 1,
          discountIdr: 9000,
        })),
        items: notes.items.flatMap((note) => [
          note,
          {
            ...note,
            kind: "discount",
            reason: null,
            amountIdr: 9000,
          },
        ]),
      },
    });

    await open();

    const discounts = within(screen.getByRole("list", { name: "Discounts" }));

    expect(
      discounts.getAllByRole("listitem").map(({ textContent }) => textContent),
    ).toEqual([
      "Bed week Discount on 1 order −Rp9,000",
      "Promo Januari Discount on 2 orders −Rp6,000",
    ]);

    expect(text("To look into")).toContain(
      "1 cancelled (Rp20,000 given back), 1 with a discount (Rp9,000)",
    );

    expect(text("To look into")).toContain("Taken in with Rp9,000 off");
  });

  it("aren't mentioned without any", async () => {
    await open();
    expect(screen.queryByRole("list", { name: "Discounts" })).toBeNull();
  });
});

describe("025 D17: deliveries", () => {
  it("have their fees, their own lateness and changes to a total", async () => {
    const { orders, notes } = DECEMBER;

    api.on[REPORT] = ok({
      ...DECEMBER,
      orders: {
        ...orders,
        fees: {
          count: 3,
          amountIdr: 20_000,
          names: [
            { name: "Far", count: 2, amountIdr: 20_000 },
            { name: "Near", count: 1, amountIdr: 0 },
          ],
        },
      },
      deliveries: {
        inTime: 4,
        late: 2,
        open: 1,
        unknown: 0,
        tickets: [
          {
            reference: "W-0005",
            deliverAt: "2026-12-21T03:00:00.000Z",
            deliveredAt: null,
          },
          {
            reference: "W-0004",
            deliverAt: "2026-12-20T03:00:00.000Z",
            deliveredAt: "2026-12-20T05:00:00.000Z",
          },
        ],
      },
      notes: {
        count: 1,
        staff: notes.staff.map((person) => ({
          ...person,
          cancellations: 0,
          refundedIdr: 0,
          deliveries: 1,
        })),
        items: notes.items.map((note) => ({
          ...note,
          kind: "delivery",
          reason: null,
          amountIdr: 64_000,
          beforeIdr: 54_000,
        })),
      },
    });

    await open();

    const rows = (name: string) =>
      within(screen.getByRole("list", { name }))
        .getAllByRole("listitem")
        .map(({ textContent }) => textContent);

    expect(rows("Pickup and delivery fees")).toEqual([
      "Far Fee on 2 orders Rp20,000",
      "Near Fee on 1 order Rp0",
    ]);

    expect(text("Delivered when planned")).toContain("4 of 6");
    fireEvent.click(screen.getByText("Show the late deliveries"));

    expect(rows("Late deliveries")).toEqual([
      expect.stringMatching(/^W-0005 Still not delivered/),
      expect.stringMatching(/^W-0004 2 h late/),
    ]);

    expect(text("To look into")).toContain("1 with another delivery");

    expect(text("To look into")).toContain(
      "Delivery changed, total from Rp54,000 to Rp64,000",
    );
  });

  it("aren't mentioned in a shop that never had any", async () => {
    await open();

    expect(
      screen.queryByRole("list", { name: "Pickup and delivery fees" }),
    ).toBeNull();

    expect(
      screen.queryByRole("region", { name: "Delivered when planned" }),
    ).toBeNull();
  });
});

describe("023 A12: without an answer", () => {
  it("keeps the report, and says that it may be out of date", async () => {
    const client = await open();

    api.on[REPORT] = "no reply";
    await act(() => client.refetchQueries());
    await settle();
    expect(screen.getByText("This may be out of date")).toBeTruthy();
    expect(text("Money received")).toContain("Rp108,000");
  });

  it("removes the report once it is refused", async () => {
    const client = await open();

    api.on[REPORT] = refused(403);
    await act(() => client.refetchQueries());
    await settle();
    expect(screen.queryByRole("region", { name: "Money received" })).toBeNull();
    expect(screen.getByText("Couldn't load the report")).toBeTruthy();
  });
});

describe("describeRange", () => {
  it.each([
    ["2026-12-26", "2026-12-26", "Saturday 26 December 2026"],
    ["2026-02-01", "2026-02-28", "February 2026"],
    ["2026-12-01", "2026-12-26", "1–26 December 2026"],
    ["2026-11-30", "2026-12-06", "30 November – 6 December 2026"],
    ["2026-12-28", "2027-01-03", "28 December 2026 – 3 January 2027"],
  ])("writes %s to %s as %s", (from, to, name) => {
    expect(describeRange({ from, to }, { withYear: true })).toBe(name);
  });
});

describe("describeChange", () => {
  const range = {
    from: "2027-01-01",
    to: "2027-01-31",
    previous: { from: "2026-12-01", to: "2026-12-31" },
  };

  it.each([
    [150, 100, "50% more than December 2026"],
    [0, 100, "100% less than December 2026"],
    [1001, 1000, "About the same as December 2026"],
    [100, 0, "Nothing in the period before (December 2026)"],
  ])("compares %i with %i", (amount, before, change) => {
    expect(describeChange(amount, before, range)).toBe(change);
  });
});
