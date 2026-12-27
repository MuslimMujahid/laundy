import { onlineManager } from "@tanstack/react-query";
import {
  act,
  fireEvent,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, it } from "vitest";
import type { ShopSession } from "@/lib/services/api/shop/shop.api";
import { shopSessionQueryOptions } from "@/lib/services/api/shop/shop.queries";
import type {
  Hold,
  Ticket,
  TicketCheckResult,
} from "@/lib/services/api/tickets/tickets.api";
import {
  createFakeApi,
  ok,
  refused,
  shopSession,
} from "@/lib/testing/fake-api";
import { button, press, renderPage } from "@/lib/testing/render-page";
import { settle } from "@/lib/testing/settle";
import { answerTo, openHistory, stopClock } from "@/lib/testing/ticket-page";
import { TicketView } from "./ticket-view";

const TICKET = "GET /tickets/by-reference/W-0001";
const CHECK = "POST /tickets/ticket-1/check";
const OPEN = "Check this order";
const SAVE = "Save the check";
const STOP = "Don't hand this over or take money yet";

const HERE = "The laundry is still here, and hasn't been paid";
const PAID = "The laundry is still here, and the customer has paid Rp54,000";
const GONE = "The customer has the laundry already, and has paid Rp54,000";

const RESTORED: Ticket = {
  id: "ticket-1",
  reference: "W-0001",
  customerName: "Ibu Sari",
  customerPhone: null,
  intakeAt: "2026-12-25T07:00:00.000Z",
  promisedAt: "2099-12-28T07:00:00.000Z",
  timeZone: "Asia/Jakarta",
  totalIdr: 54_000,
  status: "ready",
  readyAt: "2026-12-25T07:10:00.000Z",
  lines: [
    {
      id: "bed",
      serviceId: "bed",
      label: "Bed Cover",
      unit: "piece",
      quantity: 2,
      unitPriceIdr: 27_000,
      amountIdr: 54_000,
      progress: "ready",
      revision: 3,
      completedAt: "2026-12-25T07:10:00.000Z",
    },
  ],
  changes: [],
  payment: null,
  collection: null,
  holds: [],
  revision: 1,
  corrections: [],
  discount: null,
  delivery: null,
  fee: null,
  pickup: null,
  deliveryChanges: [],
  trips: [],
  outAt: null,
  cancellation: null,
  recovery: {
    recordsUntil: "2026-12-25T16:00:00.000Z",
    startedAt: "2026-12-26T02:00:00.000Z",
  },
  checks: [],
  messages: [],
};

const PAYMENT = {
  actionId: "paid",
  amountIdr: 54_000,
  method: "cash" as const,
  hasPhoto: false,
  missingPhotoReason: null,
  staffName: "Budi",
  recordedAt: "2026-12-25T07:12:00.000Z",
};

const DISPUTE: Hold = {
  actionId: "dispute",
  kind: "dispute",
  reason: "A button is missing",
  staffName: "Budi",
  openedAt: "2026-12-25T07:20:00.000Z",
  resolution: null,
};

const api = createFakeApi();
let ticket: Ticket;

/** What the backend does with a check. */
function applyCheck(body: Record<string, unknown>): Ticket {
  const { actionId, result } = body as {
    actionId: string;
    result: TicketCheckResult;
  };

  const checkedAt = "2026-12-26T03:00:00.000Z";
  const by = { actionId, staffName: "Bu Ratna" };
  const isGone = result === "handed_over";

  return {
    ...ticket,
    status: isGone ? "collected" : ticket.status,
    recovery: null,
    checks: [
      {
        ...by,
        ...(ticket.recovery ?? { recordsUntil: "", startedAt: "" }),
        result,
        checkedAt,
      },
    ],
    payment:
      result === "as_recorded"
        ? ticket.payment
        : (ticket.payment ?? {
            ...by,
            amountIdr: 54_000,
            method: null,
            hasPhoto: false,
            missingPhotoReason: null,
            recordedAt: checkedAt,
          }),
    collection: isGone ? { ...by, collectedAt: checkedAt } : null,
  };
}

// The morning after the restore.
stopClock("2026-12-26T03:30:00.000Z");

beforeEach(() => {
  ticket = RESTORED;

  api.on[TICKET] = () => ok(ticket);

  api.on[CHECK] = (body) => {
    ticket = applyCheck(body);

    return ok(ticket);
  };
});

afterEach(() => {
  act(() => onlineManager.setOnline(true));
});

const openTicket = (
  roles: ShopSession["roles"] = ["owner"],
  operatingMode: ShopSession["shop"]["operatingMode"] = "web",
) =>
  renderPage(() => (
    <TicketView
      reference="W-0001"
      membershipId="ratna"
      canChangeProgress={roles.includes("processing")}
      isCounterStaff={roles.includes("counter")}
      isOwnerAtShop={roles.includes("owner")}
      shop={{
        id: "shop-a",
        name: "Melati",
        operatingMode,
        offersDelivery: false,
      }}
    />
  ));

const choices = () =>
  [...document.querySelectorAll("form label")].map(
    ({ textContent }) => textContent,
  );

const choose = (name: string) =>
  fireEvent.click(screen.getByRole("radio", { name }));

const shows = (text: string | RegExp) => screen.queryAllByText(text).length > 0;

it("A15: stops staff until an owner has checked the order", async () => {
  ticket = {
    ...RESTORED,
    status: "received",
    readyAt: null,
    lines: RESTORED.lines.map((line) => ({
      ...line,
      progress: "received",
      completedAt: null,
    })),
  };

  await openTicket(["counter", "processing"]);

  expect(shows(STOP)).toBe(true);

  expect(
    shows(
      /backup of 25 December 2026, 23:00.*An owner has to check it at the shop first/,
    ),
  ).toBe(true);

  // A hold can only stop a handover.
  expect(
    screen.getAllByRole("button").map(({ textContent }) => textContent),
  ).toEqual(["History Nothing since intake", "Put on hold"]);

  expect(answerTo("Ready?")).toBe("Not known yet. Not done in the backup");
  expect(answerTo("Paid?")).toBe("Not known yet. Not paid in the backup");

  expect(answerTo("Hand over?")).toBe(
    "No, wait. An owner has to check it first",
  );
});

it("A15: lets the owner say what happened, but not by accident", async () => {
  const queryClient = await openTicket();
  const { queryKey } = shopSessionQueryOptions();

  queryClient.setQueryData(queryKey, { data: shopSession() });

  // The amount can't change before anyone knows if it was paid.
  expect(shows(/^Check this order first/)).toBe(true);
  expect(screen.queryByRole("button", { name: /Correct|Cancel/ })).toBeNull();

  await press(OPEN);

  expect(choices()).toEqual([HERE, PAID, GONE]);
  expect(shows(/put on hold since the backup, cancel/)).toBe(true);
  expect(shows(/corrected or cancelled since the backup, choose/)).toBe(true);

  expect(document.activeElement).toBe(screen.getAllByRole("radio")[0]);

  await press(SAVE);
  expect(shows("Choose what you found out")).toBe(true);
  expect(api.sent).toEqual([]);

  choose(GONE);
  await press(SAVE);

  expect(api.sent).toEqual([
    {
      url: "/tickets/ticket-1/check",
      actionId: expect.any(String) as string,
      membershipId: "ratna",
      result: "handed_over",
    },
  ]);

  expect(shows(STOP)).toBe(false);

  // It may have been the last one, and the lists have to know that.
  expect(queryClient.getQueryState(queryKey)?.isInvalidated).toBe(true);

  expect(shows("Already picked up, and paid")).toBe(true);

  expect(shows("Checked by Bu Ratna at 10:00.")).toBe(true);

  // Keyboard users stay where they were.
  expect(document.activeElement).toBe(
    screen.getByRole("region", { name: "Check after the backup" }),
  );

  // The payment and the pickup happened before that, nobody knows when.
  openHistory();
  const history = screen.getByRole("region", { name: "History" });

  expect(
    within(history)
      .getAllByRole("listitem")
      .map((item) => item.querySelector("p")?.textContent),
  ).toEqual([
    "Checked after the backup: Already picked up, and paid",
    "Taken in",
  ]);

  expect(answerTo("Paid?")).toBe("Yes. Recorded by Bu Ratna's check");
  expect(answerTo("Collected?")).toBe("Yes. Recorded by Bu Ratna's check");
});

it("A15: only offers what is possible", async () => {
  ticket = { ...RESTORED, payment: PAYMENT };
  const queryClient = await openTicket();

  expect(shows(/^Check this order first/)).toBe(true);

  await press(OPEN);

  expect(choices()).toEqual([
    "The laundry is still here",
    "The customer has the laundry already",
  ]);

  expect(shows(/corrected or cancelled since the backup/)).toBe(false);

  choose("The customer has the laundry already");

  // A colleague puts it on hold meanwhile.
  ticket = { ...ticket, holds: [DISPUTE] };
  await act(() => queryClient.invalidateQueries());
  await settle();

  expect(choices()).toEqual(["The laundry is still here"]);
  expect(shows(/settle the hold below first/)).toBe(true);

  await press(SAVE);
  expect(shows("Choose what you found out")).toBe(true);
  expect(api.sent).toEqual([]);
});

it("can't be checked where a phone decides about payments", async () => {
  await openTicket(["owner"], "hybrid");

  expect(shows(STOP)).toBe(true);

  expect(shows(/Orders are checked on this shop's designated phone/)).toBe(
    true,
  );

  expect(screen.queryByRole("button", { name: OPEN })).toBeNull();
});

it("A16: finds out whether a check was saved when the reply is lost", async () => {
  api.on[CHECK] = (body) => {
    ticket = applyCheck(body);

    return "no reply";
  };

  await openTicket();
  await press(OPEN);
  choose(PAID);
  await press(SAVE);

  await waitFor(() =>
    expect(shows("Paid since, laundry still here")).toBe(true),
  );

  expect(api.sent).toHaveLength(1);
});

it("A16: tries again with the same ID, and never while it isn't known", async () => {
  api.on[CHECK] = "no reply";
  await openTicket();
  await press(OPEN);
  choose(PAID);

  api.on[TICKET] = "no reply";
  await press(SAVE);

  expect(shows("Outcome unknown")).toBe(true);
  expect(button(SAVE).getAttribute("aria-disabled")).toBe("true");

  api.on[TICKET] = () => ok(ticket);
  await press("Check again");
  expect(shows("The change was not saved")).toBe(true);
  expect(shows(STOP)).toBe(true);

  api.on[CHECK] = (body) => {
    ticket = applyCheck(body);

    return ok(ticket);
  };

  await press(SAVE);

  const [first, second] = api.sent;

  expect(second).toEqual(first);
  expect(shows(STOP)).toBe(false);
});

it("A16: shows what another owner has found out meanwhile", async () => {
  api.on[CHECK] = () => {
    ticket = {
      ...applyCheck({ actionId: "other", result: "as_recorded" }),
    };

    return refused(409, "ALREADY_CHECKED");
  };

  await openTicket();
  await press(OPEN);
  choose(GONE);
  await press(SAVE);

  expect(shows("The change was not saved")).toBe(true);
  expect(shows("Nothing had changed")).toBe(true);
  expect(screen.queryByRole("button", { name: SAVE })).toBeNull();
});

it("waits for the connection", async () => {
  await openTicket();
  await press(OPEN);
  act(() => onlineManager.setOnline(false));

  expect(button(SAVE).getAttribute("aria-disabled")).toBe("true");
  expect(shows(/Disconnected. Nothing can be changed/)).toBe(true);
});
