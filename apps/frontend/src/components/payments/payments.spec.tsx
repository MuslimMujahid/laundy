import { onlineManager } from "@tanstack/react-query";
import { act, fireEvent, screen, within } from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeEach, expect, it } from "vitest";
import type {
  DailyPayment,
  DailyPayments,
  DailyRefund,
} from "@/lib/services/api/payments/payments.api";
import type { ShopSession } from "@/lib/services/api/shop/shop.api";
import {
  createFakeApi,
  ok,
  refused,
  shopSession,
} from "@/lib/testing/fake-api";
import { press, renderPage } from "@/lib/testing/render-page";
import { settle } from "@/lib/testing/settle";
import { Payments } from "./payments";

const api = createFakeApi();
const DAILY = "GET /payments/daily";

const paid = (changes: Partial<DailyPayment>): DailyPayment => ({
  actionId: "a1",
  reference: "W-0001",
  amountIdr: 54_000,
  method: "cash",
  hasPhoto: false,
  missingPhotoReason: null,
  isFromCheck: false,
  membershipId: "ada",
  staffName: "Ada",
  recordedAt: "2026-12-26T04:48:00.000Z",
  ...changes,
});

const CASH = { method: "cash" as const, count: 1, amountIdr: 54_000 };
const QRIS = { method: "qris" as const, count: 1, amountIdr: 20_000 };

const TODAY: DailyPayments = {
  takenAt: "2026-12-26T07:30:00.000Z",
  day: "2026-12-26",
  today: "2026-12-26",
  total: { count: 2, amountIdr: 74_000 },
  methods: [CASH, QRIS],
  staff: [
    {
      membershipId: "ada",
      staffName: "Ada",
      count: 2,
      amountIdr: 74_000,
      methods: [CASH, QRIS],
      refundMethods: [],
    },
  ],
  refundTotal: { count: 0, amountIdr: 0 },
  refundMethods: [],
  refunds: [],
  payments: [
    paid({
      actionId: "a2",
      reference: "W-0002",
      amountIdr: 20_000,
      method: "qris",
      hasPhoto: true,
    }),
    paid({}),
  ],
};

const emptyDay = (day: string): DailyPayments => ({
  ...TODAY,
  day,
  total: { count: 0, amountIdr: 0 },
  methods: [],
  staff: [],
  payments: [],
});

const list = (name: string) =>
  within(screen.getByRole("list", { name }))
    .getAllByRole("listitem")
    .map(({ textContent }) => textContent?.replace(/\s+/g, " ").trim());

const every = () => screen.getByRole("region", { name: "Every payment" });
const next = () => screen.queryByRole("link", { name: "Next day" });

const open = (changes?: Partial<ShopSession>, day?: string) =>
  renderPage(() => <Payments session={shopSession(changes)} day={day} />);

beforeEach(() => {
  api.on[DAILY] = ({ day }) =>
    ok(
      day === undefined || day === TODAY.day ? TODAY : emptyDay(day as string),
    );
});

afterEach(() => act(() => onlineManager.setOnline(true)));

it("adds up the day by method and by person", async () => {
  await open();

  expect(screen.getByText("Today, Saturday 26 December 2026")).toBeTruthy();

  expect(
    screen.getByRole("heading", { name: "2 payments" }).parentElement
      ?.textContent,
  ).toContain("Rp74,000");

  expect(list("By method")).toEqual([
    "Cash 1 payment Rp54,000",
    "Transfer Rp0",
    "QRIS 1 payment Rp20,000",
  ]);

  expect(
    screen.getByRole("region", { name: "By staff member" }).textContent,
  ).toContain("Cash Rp54,000 QRIS Rp20,000");
});

const REFUND: DailyRefund = {
  actionId: "r1",
  reference: "W-0009",
  amountIdr: 60_000,
  method: "cash",
  reason: "Changed their mind",
  membershipId: "budi",
  staffName: "Budi",
  refundedAt: "2026-12-26T06:05:00.000Z",
};

const BACK = { method: "cash" as const, count: 1, amountIdr: 60_000 };

/** The day with money that went back, from an order paid on an earlier day. */
const withRefund = (reason: string | null = REFUND.reason): DailyPayments => ({
  ...TODAY,
  staff: [
    ...TODAY.staff,
    {
      membershipId: "budi",
      staffName: "Budi",
      count: 0,
      amountIdr: 0,
      methods: [],
      refundMethods: [BACK],
    },
  ],
  refundTotal: BACK,
  refundMethods: [BACK],
  refunds: [{ ...REFUND, reason }],
});

const givenBack = () =>
  screen.queryByRole("region", { name: "Given back for cancelled orders" });

it("020 A27: shows what was given back, by whom and why", async () => {
  api.on[DAILY] = ok(withRefund());
  await open();

  expect(
    screen.getByRole("heading", { name: "2 payments" }).parentElement
      ?.textContent,
  ).toContain("Rp60,000 given back, Rp14,000 left");

  expect(list("By method")).toEqual([
    "Cash 1 payment Rp54,000Rp60,000 given back, Rp6,000 more than came in",
    "Transfer Rp0",
    "QRIS 1 payment Rp20,000",
  ]);

  expect(
    screen.getByRole("region", { name: "By staff member" }).textContent,
  ).toContain("Gave back Rp60,000 in cash");

  expect(givenBack()?.textContent).toContain(
    "13:05 W-0009 BudiReason: Changed their mindRp60,000 Cash",
  );
});

it("020 A27: keeps the reason at the shop", async () => {
  api.on[DAILY] = ok(withRefund(null));
  await open({ context: "remote" });
  expect(givenBack()?.textContent).toContain("Rp60,000");
  expect(givenBack()?.textContent).not.toContain("Reason");
  expect(within(givenBack()!).queryByRole("link")).toBeNull();
});

it("has no list of refunds when there were none", async () => {
  await open();
  expect(givenBack()).toBeNull();
});

it("goes to the day before, and never past today", async () => {
  await open();
  expect(next()).toBeNull();

  expect(
    screen.getByRole("link", { name: "Previous day" }).getAttribute("href"),
  ).toBe("/payments?day=2026-12-25");
});

it("goes back to today from the day before", async () => {
  await open({}, "2026-12-25");

  expect(screen.getByText("Friday 25 December 2026")).toBeTruthy();
  expect(screen.getByText("No payments")).toBeTruthy();
  expect(next()?.getAttribute("href")).toBe("/payments");
  expect(screen.queryByRole("link", { name: "Today" })).toBeNull();
});

it("has a short way to today from any other day", async () => {
  await open({}, "2026-12-01");

  expect(next()?.getAttribute("href")).toBe("/payments?day=2026-12-02");

  expect(screen.getByRole("link", { name: "Today" }).getAttribute("href")).toBe(
    "/payments",
  );
});

it("only leads back from a day that hasn't come yet", async () => {
  await open({}, "2027-01-05");

  expect(next()).toBeNull();
  expect(screen.getByRole("link", { name: "Today" })).toBeTruthy();
});

it("never shows one day's totals under another day", async () => {
  let answer = () => {};

  const held = new Promise<void>((resolve) => (answer = resolve));

  function Page() {
    const [day, setDay] = useState<string>();

    return (
      <>
        <button onClick={() => setDay("2026-12-25")}>Other day</button>
        <Payments session={shopSession()} day={day} />
      </>
    );
  }

  await renderPage(() => <Page />);
  expect(screen.getAllByText("Rp74,000")).toHaveLength(2);

  api.on[DAILY] = async () => {
    await held;

    return ok(emptyDay("2026-12-25"));
  };

  await press("Other day");
  expect(screen.queryByText("Rp74,000")).toBeNull();
  answer();
  await settle();
  expect(screen.getByText("No payments")).toBeTruthy();
});

it("opens tickets and photos at the shop", async () => {
  api.on["GET /payments/a2/photo"] = ok({ jpeg: "/9j/2Q==" });
  await open();

  expect(
    within(every())
      .getAllByRole("link")
      .map((link) => link.getAttribute("href")),
  ).toEqual(["/tickets/W-0002", "/tickets/W-0001"]);

  await press("View photo of the payment for W-0002");

  expect(screen.getByRole("img").getAttribute("src")).toBe(
    "data:image/jpeg;base64,/9j/2Q==",
  );

  await press("Hide photo of the payment for W-0002");
  expect(screen.queryByRole("img")).toBeNull();
});

it("says that a photo is missing, and lets the owner try again", async () => {
  api.on["GET /payments/a2/photo"] = refused(404, "NOT_FOUND");
  await open();
  await press("View photo of the payment for W-0002");

  expect(within(every()).getByRole("alert").textContent).toContain(
    "Refused: NOT_FOUND",
  );

  api.on["GET /payments/a2/photo"] = ok({ jpeg: "/9j/2Q==" });
  await press("Try again");
  expect(screen.getByRole("img")).toBeTruthy();
});

it("opens neither of them elsewhere", async () => {
  await open({ context: "remote" });

  expect(within(every()).queryAllByRole("link")).toEqual([]);
  expect(screen.queryByRole("button", { name: /photo/ })).toBeNull();
  expect(every().textContent).toContain("can only be opened at the shop");
});

it("points out what has no photo, with the reason if there is one", async () => {
  api.on[DAILY] = ok({
    ...TODAY,
    payments: [
      paid({ actionId: "x", method: "transfer", missingPhotoReason: "Broken" }),
      paid({ actionId: "y", method: "qris" }),
      paid({ actionId: "z", method: "cash" }),
    ],
  });

  await open();

  const rows = within(every())
    .getAllByRole("listitem")
    .map((row) => within(row).queryByText(/^No photo/)?.parentElement)
    .map((flag) => flag?.textContent);

  expect(rows).toEqual(["No photo: Broken", "No photo", undefined]);
});

it("says that money from a check may be from another day", async () => {
  api.on[DAILY] = ok({
    ...TODAY,
    methods: [{ method: null, count: 1, amountIdr: 54_000 }],
    payments: [paid({ method: null, isFromCheck: true })],
  });

  await open();
  expect(list("By method")).toContain("Method not recorded 1 payment Rp54,000");
  expect(screen.getByRole("note").textContent).toContain("another day");
});

it("keeps the day when a refresh fails, and says so", async () => {
  const client = await open();

  expect(screen.queryByText("This may be out of date")).toBeNull();
  api.on[DAILY] = "no reply";
  await act(() => client.refetchQueries());
  await settle();

  expect(screen.getByText("This may be out of date")).toBeTruthy();

  expect(
    screen.getByText(/Last confirmed 26 December 2026, 14:30/),
  ).toBeTruthy();

  expect(screen.getByRole("heading", { name: "2 payments" })).toBeTruthy();
});

it("keeps the day while disconnected", async () => {
  await open();
  act(() => onlineManager.setOnline(false));
  expect(screen.getByText("This may be out of date")).toBeTruthy();
  expect(screen.getByRole("heading", { name: "2 payments" })).toBeTruthy();
});

it("removes everything once the owner may no longer see it", async () => {
  const client = await open();

  api.on[DAILY] = refused(403, "FORBIDDEN");
  await act(() => client.refetchQueries());
  await settle();
  expect(document.body.textContent).not.toContain("Rp74,000");
  expect(screen.getByText("Couldn't load the payments")).toBeTruthy();
});

it("can try again when nothing could be loaded", async () => {
  api.on[DAILY] = "no reply";
  await open();
  api.on[DAILY] = ok(TODAY);
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  await settle();
  expect(screen.getByRole("heading", { name: "2 payments" })).toBeTruthy();
});
