import {
  focusManager,
  onlineManager,
  QueryClientProvider,
} from "@tanstack/react-query";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { AxiosError, type InternalAxiosRequestConfig } from "axios";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createQueryClient } from "@/lib/query-client";
import { api } from "@/lib/services/api/api";
import type { OperatingMode } from "@/lib/services/api/shop/shop.api";
import type {
  RefundMethod,
  Ticket,
} from "@/lib/services/api/tickets/tickets.api";
import { promoOf } from "@/lib/testing/promos";
import { settle } from "@/lib/testing/settle";
import {
  answerTo,
  openHistory,
  promise,
  serviceButton,
  stopClock,
  inRouter,
} from "@/lib/testing/ticket-page";
import { TicketView } from "./ticket-view";

const UNPAID: Ticket = {
  id: "ticket-1",
  reference: "W-0001",
  customerName: "Ibu Sari",
  customerPhone: "0812 3456 7890",
  intakeAt: "2026-12-25T07:00:00.000Z",
  promisedAt: "2099-12-28T07:00:00.000Z",
  timeZone: "Asia/Jakarta",
  totalIdr: 46_000,
  status: "received",
  revision: 1,
  readyAt: null,
  lines: [
    {
      id: "wash",
      serviceId: "wash",
      label: "Cuci Setrika",
      unit: "kg",
      quantity: 300,
      unitPriceIdr: 7000,
      amountIdr: 21_000,
      progress: "received",
      revision: 1,
      completedAt: null,
    },
    {
      id: "bed",
      serviceId: "bed",
      label: "Bed Cover",
      unit: "piece",
      quantity: 1,
      unitPriceIdr: 25_000,
      amountIdr: 25_000,
      progress: "received",
      revision: 1,
      completedAt: null,
    },
  ],
  changes: [],
  payment: null,
  collection: null,
  holds: [],
  corrections: [],
  discount: null,
  delivery: null,
  fee: null,
  pickup: null,
  deliveryChanges: [],
  trips: [],
  outAt: null,
  cancellation: null,
  recovery: null,
  checks: [],
  messages: [],
};

const PAID: Ticket = {
  ...UNPAID,
  payment: {
    actionId: "paid",
    amountIdr: 46_000,
    method: "cash",
    hasPhoto: false,
    missingPhotoReason: null,
    staffName: "Budi",
    recordedAt: "2026-12-25T07:12:00.000Z",
  },
};

const LOST: Ticket = {
  ...UNPAID,
  holds: [
    {
      actionId: "lost",
      kind: "lost_ticket",
      reason: "Washed",
      staffName: "Budi",
      openedAt: "2026-12-25T07:20:00.000Z",
      resolution: null,
    },
  ],
};

type Sent = {
  url: string;
  actionId: string;
  expectedRevision: number;
  reason: string;
  refundMethod?: RefundMethod;
  customerName: string;
  customerPhone?: string;
  promisedAt: string;
  lines: { lineId: string; quantity: number }[];
};

/** The ticket after a correction, as the real backend would answer. */
function correct(ticket: Ticket, request: Sent): Ticket {
  const { actionId, reason, customerName, promisedAt } = request;
  const customerPhone = request.customerPhone ?? null;

  const lines = ticket.lines.map((line) => {
    const quantity =
      request.lines.find(({ lineId }) => lineId === line.id)?.quantity ??
      line.quantity;

    const product = quantity * line.unitPriceIdr;

    return {
      ...line,
      quantity,
      amountIdr: line.unit === "kg" ? product / 100 : product,
    };
  });

  const totalIdr = lines.reduce((sum, { amountIdr }) => sum + amountIdr, 0);
  const revision = ticket.revision + 1;

  const after = {
    customerName,
    customerPhone,
    promisedAt,
    totalIdr,
    discountIdr: 0,
  };

  return {
    ...ticket,
    ...after,
    lines,
    revision,
    corrections: [
      {
        actionId,
        revision,
        reason,
        before: {
          customerName: ticket.customerName,
          customerPhone: ticket.customerPhone,
          promisedAt: ticket.promisedAt,
          totalIdr: ticket.totalIdr,
          discountIdr: ticket.discount?.amountIdr ?? 0,
        },
        after,
        lines: lines.flatMap((line, index) => {
          const before = ticket.lines[index];

          return !before || before.quantity === line.quantity
            ? []
            : { lineId: line.id, before, after: line };
        }),
        staffName: "Ibu Rina",
        correctedAt: `2026-12-25T08:0${revision}:00.000Z`,
      },
      ...ticket.corrections,
    ],
  };
}

function cancel(
  ticket: Ticket,
  { actionId, reason, refundMethod }: Sent,
): Ticket {
  return {
    ...ticket,
    status: "cancelled",
    cancellation: {
      actionId,
      reason,
      staffName: "Ibu Rina",
      cancelledAt: "2026-12-25T09:00:00.000Z",
      refundMethod: refundMethod ?? null,
    },
  };
}

function whyRefused(ticket: Ticket, request: Sent): string | null {
  if (ticket.cancellation) {
    return "CANCELLED";
  }

  if (ticket.payment && !request.refundMethod) {
    return "ALREADY_PAID";
  }

  return request.expectedRevision === ticket.revision ? null : "TICKET_CHANGED";
}

/** Stands in for the network under the real Axios client. */
class FakeBackend {
  ticket = UNPAID;
  sent: Sent[] = [];
  /** Whether requests reach the backend, and whether replies come back. */
  arrives = true;
  losesReplies = false;
  canLoad = true;
  /** Holds the reply to a change back until it resolves. */
  hold = Promise.resolve();

  handle = async (config: InternalAxiosRequestConfig) => {
    const { method, url = "", data } = config;
    const reply = { status: 200, statusText: "", headers: {}, config };
    const lost = new AxiosError("Lost", AxiosError.ERR_NETWORK, config);

    if (method === "post") {
      const request = { ...(JSON.parse(data as string) as Sent), url };

      this.sent.push(request);
      await this.hold;

      const code = whyRefused(this.ticket, request);

      if (code) {
        throw new AxiosError("Failed", undefined, config, undefined, {
          ...reply,
          status: 409,
          data: { error: { code, message: `Refused: ${code}`, details: {} } },
        });
      }

      if (this.arrives) {
        this.ticket = url.endsWith("/correction")
          ? correct(this.ticket, request)
          : cancel(this.ticket, request);
      }

      if (!this.arrives || this.losesReplies) {
        throw lost;
      }
    } else if (!this.canLoad) {
      throw lost;
    }

    return { ...reply, data: { data: this.ticket } };
  };
}

const originalAdapter = api.defaults.adapter;
let backend: FakeBackend;

// 17:00 at the shop.
stopClock("2026-12-25T10:00:00.000Z");

beforeEach(() => {
  backend = new FakeBackend();
  api.defaults.adapter = backend.handle;
});

afterEach(() => {
  api.defaults.adapter = originalAdapter;
  act(() => onlineManager.setOnline(true));
  focusManager.setFocused(undefined);
  sessionStorage.clear();
});

type Person = {
  isOwnerAtShop?: boolean;
  isCounterStaff?: boolean;
  canChangeProgress?: boolean;
  operatingMode?: OperatingMode;
};

async function openTicket({
  isOwnerAtShop = true,
  isCounterStaff = false,
  canChangeProgress = !isOwnerAtShop,
  operatingMode = "web",
}: Person = {}) {
  const queryClient = createQueryClient();

  // Retries are tested with the query client. Here they would only add delay.
  queryClient.setDefaultOptions({ queries: { retry: false } });

  render(
    <QueryClientProvider client={queryClient}>
      {inRouter(
        <TicketView
          reference="W-0001"
          membershipId="rina"
          canChangeProgress={canChangeProgress}
          isCounterStaff={isCounterStaff}
          isOwnerAtShop={isOwnerAtShop}
          shop={{
            id: "shop-a",
            name: "Melati",
            operatingMode,
            offersDelivery: false,
          }}
        />,
      )}
    </QueryClientProvider>,
  );

  await screen.findByRole("heading", { name: "Ticket W-0001" });
}

const CORRECT = "Correct this ticket";
const CANCEL = "Cancel this order";
const SAVE = "Save the correction";
const CONFIRM_CANCEL = "Yes, cancel W-0001";
const WHY_CORRECT = "Why is this being corrected?";
const WHY_CANCEL = "Why is the order being cancelled?";
const WEIGHT = "Cuci Setrika (kg)";

const button = (name: string) =>
  screen.getByRole<HTMLButtonElement>("button", { name });

const findButton = (name: string) => screen.queryByRole("button", { name });
const press = (name: string) => fireEvent.click(button(name), { detail: 1 });
const isBlocked = (name: string) => button(name).ariaDisabled === "true";

const isStartBlocked = () =>
  serviceButton("Start Bed Cover").ariaDisabled === "true";

const field = (name: string) => screen.getByLabelText<HTMLInputElement>(name);

const type = (name: string, value: string) =>
  fireEvent.change(field(name), { target: { value } });

/** What can be pressed, apart from the history. */
const listButtons = () =>
  screen
    .getAllByRole("button")
    .map(({ textContent }) => textContent)
    .filter((name) => !name?.startsWith("History"));

const region = (name: string) => screen.getByRole("region", { name });
const section = () => region("What to do");

async function submit(name: string) {
  button(name).focus();
  fireEvent.click(button(name));
  await settle();
}

/** Loads the ticket again, as happens when staff return to the window. */
async function refresh() {
  act(() => {
    focusManager.setFocused(false);
    focusManager.setFocused(true);
  });

  await settle();
}

async function reweigh(weight = "4") {
  press(CORRECT);
  type(WHY_CORRECT, "Weighed again");
  type(WEIGHT, weight);
  await submit(SAVE);
}

async function cancelOrder() {
  press(CANCEL);
  type(WHY_CANCEL, "Changed their mind");
  await submit(CONFIRM_CANCEL);
}

describe("correcting a ticket", () => {
  it("starts from the current values and saves the new weight", async () => {
    await openTicket();
    press(CORRECT);

    expect(document.activeElement).toBe(field(WHY_CORRECT));

    expect(
      [
        "Customer name",
        "Phone number (optional)",
        WEIGHT,
        "Bed Cover (pieces)",
      ].map((name) => field(name).value),
    ).toEqual(["Ibu Sari", "0812 3456 7890", "3", "1"]);

    expect(
      screen.getByRole("radio", { name: "Keep 28 December 2099 14:00" })
        .ariaChecked,
    ).toBe("true");

    type(WHY_CORRECT, " Weighed again ");
    type(WEIGHT, "4");
    expect(screen.getByText("Rp53,000", { selector: "output" })).toBeTruthy();
    await submit(SAVE);

    expect(backend.sent).toEqual([
      {
        url: "/tickets/ticket-1/correction",
        actionId: expect.any(String) as string,
        membershipId: "rina",
        expectedRevision: 1,
        reason: "Weighed again",
        customerName: "Ibu Sari",
        customerPhone: "0812 3456 7890",
        promisedAt: "2099-12-28T07:00:00.000Z",
        lines: [
          { lineId: "wash", quantity: 400 },
          { lineId: "bed", quantity: 1 },
        ],
      },
    ]);

    expect(region("Corrections").textContent).toContain(
      "The correction was savedThe total is Rp53,000.",
    );

    expect(document.activeElement).toBe(region("Corrections"));
    expect(answerTo("Paid?")).toBe("Not yet. Rp53,000 to pay");

    openHistory();

    expect(
      within(region("History")).getAllByRole("listitem")[0]?.textContent,
    ).toBe(
      "CorrectedReason: Weighed againCuci Setrika: from 3 kg to 4 kgTotal: from Rp46,000 to Rp53,000Ibu Rina, today 15:02",
    );
  });

  it("024 A7: works the discount out again, with the terms from intake", async () => {
    const promo = promoOf({ percent: 10, minimumIdr: 40_000 });
    const discounted = { ...UNPAID, totalIdr: 41_400 };

    backend.ticket = {
      ...discounted,
      discount: { amountIdr: 4600, promo },
      corrections: [
        {
          actionId: "earlier",
          revision: 1,
          reason: "Weighed again",
          before: { ...discounted, totalIdr: 32_000, discountIdr: 0 },
          after: { ...discounted, discountIdr: 4600 },
          lines: [],
          staffName: "Ibu Rina",
          correctedAt: "2026-12-25T07:20:00.000Z",
        },
      ],
    };

    await openTicket();

    expect(region("Services").textContent).toContain(
      "Promo Januari−Rp4,600TotalRp41,400",
    );

    openHistory();
    screen.getByText("Discount: from Rp0 to Rp4,600");
    press(CORRECT);
    type(WEIGHT, "4");
    expect(section().textContent).toContain("Promo Januari−Rp5,300");
    screen.getByText("Rp47,700", { selector: "output" });

    type(WEIGHT, "1");

    expect(section().textContent).toContain(
      "Promo JanuariNo discount. Rp8,000 short of Rp40,000",
    );

    screen.getByText("Rp32,000", { selector: "output" });
  });

  it("shows the customer and promise from before in the history", async () => {
    await openTicket();
    press(CORRECT);
    type(WHY_CORRECT, "Misheard");
    type("Customer name", "Ibu Santi");
    type("Phone number (optional)", " ");
    promise("30 December", "9:30");
    await submit(SAVE);

    expect(backend.sent).toMatchObject([
      { customerName: "Ibu Santi", promisedAt: "2099-12-30T02:30:00.000Z" },
    ]);

    expect(backend.sent[0]).not.toHaveProperty("customerPhone");

    const text = region("History").textContent;

    for (const change of [
      "Customer name: from Ibu Sari to Ibu Santi",
      "Phone: from 0812 3456 7890 to none",
      "Promised for: from 28 December 2099, 14:00 to 30 December 2099, 09:30",
    ]) {
      expect(text).toContain(change);
    }

    expect(text).not.toContain("Total:");
  });

  it("says what is wrong and sends nothing", async () => {
    backend.ticket = { ...UNPAID, promisedAt: "2026-12-28T07:00:00.000Z" };
    await openTicket();
    press(CORRECT);
    type("Customer name", " ");
    promise("25 December", "09:00");
    type(WEIGHT, "0");
    type("Bed Cover (pieces)", "1.5");
    await submit(SAVE);

    for (const message of [
      "Enter why this is being corrected",
      "Enter the customer's name",
      "Choose a time later than now",
      "Enter a weight above 0 with at most 2 decimals, such as 2.5",
      "Enter a whole number of pieces above 0",
    ]) {
      expect(screen.getByText(message)).toBeTruthy();
    }

    expect(backend.sent).toEqual([]);
  });

  it("asks for a change when there is none", async () => {
    await openTicket();
    await reweigh("3.00");
    expect(screen.getByText(/Nothing is different yet/)).toBeTruthy();
    expect(backend.sent).toEqual([]);

    type(WEIGHT, "4");
    expect(screen.queryByText(/Nothing is different yet/)).toBeNull();
    await submit(SAVE);
    expect(backend.sent).toHaveLength(1);
  });

  it("keeps the exact promise of a late ticket", async () => {
    const promisedAt = "2026-12-25T07:30:12.345Z";

    backend.ticket = { ...UNPAID, promisedAt };
    await openTicket();
    await reweigh();
    expect(backend.sent).toMatchObject([{ promisedAt }]);
  });

  it("keeps the customer of a lost ticket", async () => {
    backend.ticket = LOST;
    await openTicket();
    press(CORRECT);

    expect(field("Customer name").readOnly).toBe(true);
    expect(field("Phone number (optional)").readOnly).toBe(true);

    expect(
      screen.getAllByText(/until the hold for the lost ticket/),
    ).toHaveLength(2);

    press("Go back");
    await reweigh();
    expect(backend.ticket.totalIdr).toBe(53_000);
  });

  it("keeps the rest of a correction when the ticket gets lost", async () => {
    await openTicket();
    press(CORRECT);
    type(WHY_CORRECT, "Weighed again");
    type("Customer name", "");
    type("Phone number (optional)", "0899 9999 9999");
    type(WEIGHT, "4");
    backend.ticket = LOST;
    await refresh();
    await submit(SAVE);

    expect(backend.sent).toMatchObject([
      {
        reason: "Weighed again",
        customerName: "Ibu Sari",
        customerPhone: "0812 3456 7890",
        lines: [{ quantity: 400 }, { quantity: 1 }],
      },
    ]);
  });

  it("forgets what was typed after going back", async () => {
    await openTicket();
    press(CORRECT);
    type(WEIGHT, "9");
    button("Go back").focus();
    press("Go back");
    expect(document.activeElement).toBe(button(CORRECT));
    press(CORRECT);
    expect(field(WEIGHT).value).toBe("3");
  });
});

describe("a ticket that someone else corrects first", () => {
  const byColleague = () =>
    correct(UNPAID, {
      url: "",
      actionId: "colleague",
      expectedRevision: 1,
      reason: "Misheard",
      customerName: "Ibu Santi",
      promisedAt: UNPAID.promisedAt,
      lines: [],
    });

  it("says that nothing was saved and shows the ticket as it is", async () => {
    await openTicket();
    press(CORRECT);
    type(WHY_CORRECT, "Weighed again");
    type(WEIGHT, "4");
    backend.ticket = byColleague();
    await submit(SAVE);

    expect(section().textContent).toContain("The change was not saved");
    expect(section().textContent).toContain("Refused: TICKET_CHANGED");
    expect(region("History").textContent).toContain("Ibu Santi");

    // Sending the old values again would undo the colleague's correction.
    expect(field(WHY_CORRECT).value).toBe("Weighed again");
    expect(isBlocked(SAVE)).toBe(true);
    await submit(SAVE);
    expect(backend.sent).toHaveLength(1);

    press("Go back");
    press(CORRECT);
    expect(field("Customer name").value).toBe("Ibu Santi");
    expect(isBlocked(SAVE)).toBe(false);
  });

  it("notices it before anything is sent, also after an own change", async () => {
    await openTicket();
    await reweigh();
    press(CORRECT);
    backend.ticket = { ...byColleague(), revision: 3 };
    await refresh();

    expect(isBlocked(SAVE)).toBe(true);
    expect(section().textContent).toContain("corrected after you opened this");
  });
});

describe("a ticket that ends before the correction arrives", () => {
  const CANCELLED = cancel(UNPAID, {
    actionId: "cancelled",
    reason: "Changed their mind",
  } as Sent);

  it.each([
    ["paid", PAID, "Refused: ALREADY_PAID", "This ticket has been paid"],
    ["cancelled", CANCELLED, "Refused: CANCELLED", "This order was cancelled"],
  ])(
    "says that nothing was saved once it is %s",
    async (_, ticket, ...text) => {
      await openTicket();
      press(CORRECT);
      type(WHY_CORRECT, "Weighed again");
      type(WEIGHT, "4");
      backend.ticket = ticket;
      await submit(SAVE);

      for (const expected of ["The change was not saved", ...text]) {
        expect(document.body.textContent).toContain(expected);
      }

      expect(section().contains(document.activeElement)).toBe(true);
    },
  );

  it("doesn't suggest another attempt after a lost request", async () => {
    await openTicket();
    backend.arrives = false;
    backend.canLoad = false;
    await reweigh();
    backend.ticket = PAID;
    backend.canLoad = true;
    press("Check again");
    await settle();

    expect(section().textContent).toContain("The change was not saved");
    expect(section().textContent).not.toContain("Try again");
  });

  it.each([
    ["starting a service", "Start Bed Cover"],
    ["putting it on hold", "Put on hold"],
  ])("moves the focus to the reason while %s", async (_, name) => {
    await openTicket({ isOwnerAtShop: false, isCounterStaff: true });
    button(name).focus();
    backend.ticket = CANCELLED;
    await refresh();

    expect(document.activeElement).toBe(section());
    expect(section().textContent).toContain("This order was cancelled");
  });

  it("leaves the focus alone when it was nowhere", async () => {
    await openTicket({ isOwnerAtShop: false, isCounterStaff: true });
    backend.ticket = CANCELLED;
    await refresh();
    expect(screen.getByText("This order was cancelled")).toBeTruthy();
    expect(document.activeElement).toBe(document.body);
  });
});

describe("cancelling an order", () => {
  it("asks first, then shows who cancelled it, when and why", async () => {
    await openTicket();
    press(CANCEL);
    expect(document.activeElement).toBe(field(WHY_CANCEL));
    await submit(CONFIRM_CANCEL);

    expect(
      screen.getByText("Enter why the order is being cancelled"),
    ).toBeTruthy();

    expect(backend.sent).toEqual([]);

    type(WHY_CANCEL, "Changed their mind");
    await submit(CONFIRM_CANCEL);

    expect(backend.sent).toEqual([
      {
        url: "/tickets/ticket-1/cancellation",
        actionId: expect.any(String) as string,
        membershipId: "rina",
        expectedRevision: 1,
        reason: "Changed their mind",
      },
    ]);

    expect(screen.getByText("This order was cancelled")).toBeTruthy();
    expect(document.activeElement).toBe(section());
    expect(section().textContent).toContain("Changed their mind");

    expect(section().textContent).toContain(
      "Ibu Rina, 25 December 2026, 16:00",
    );

    expect(listButtons()).toEqual([]);

    expect(region("History").textContent).toContain(
      "CancelledReason: Changed their mindIbu Rina, today 16:00",
    );
  });

  it("leaves staff nothing to do", async () => {
    backend.ticket = cancel(LOST, {
      actionId: "cancelled",
      reason: "Changed their mind",
    } as Sent);

    await openTicket({ isOwnerAtShop: false, isCounterStaff: true });

    expect(screen.getByText(/Don't work on it or take a payment/)).toBeTruthy();
    expect(listButtons()).toEqual([]);
    expect(screen.queryByRole("region", { name: "Hold" })).toBeNull();
    expect(screen.queryByRole("region", { name: "Collection" })).toBeNull();
  });
});

describe("020: cancelling at the counter, without the owner", () => {
  const atCounter = { isOwnerAtShop: false, isCounterStaff: true };

  it("A23: is possible, but a correction isn't", async () => {
    await openTicket(atCounter);
    expect(findButton(CORRECT)).toBeNull();
    await cancelOrder();
    expect(screen.getByText("This order was cancelled")).toBeTruthy();
    expect(backend.sent[0]).not.toHaveProperty("refundMethod");
  });

  it("A24: asks how the money went back", async () => {
    backend.ticket = PAID;
    await openTicket(atCounter);
    await cancelOrder();

    expect(
      screen.getByText("Give the money back first, then choose how"),
    ).toBeTruthy();

    expect(backend.sent).toEqual([]);

    fireEvent.click(screen.getByRole("radio", { name: "Transfer" }));
    await submit(CONFIRM_CANCEL);
    expect(backend.sent[0]?.refundMethod).toBe("transfer");

    expect(section().textContent).toContain(
      "Rp46,000 was given back by transfer.",
    );
  });

  it("A24: asks for it when a colleague takes the money meanwhile", async () => {
    await openTicket(atCounter);
    press(CANCEL);
    type(WHY_CANCEL, "Changed their mind");
    backend.ticket = PAID;
    await submit(CONFIRM_CANCEL);
    expect(backend.ticket.cancellation).toBeNull();

    // What was typed is still there.
    expect(field(WHY_CANCEL).value).toBe("Changed their mind");
    fireEvent.click(screen.getByRole("radio", { name: "Cash" }));
    await submit(CONFIRM_CANCEL);

    expect(backend.ticket.cancellation?.refundMethod).toBe("cash");
  });

  it("A26: is up to the owner while the order is on hold", async () => {
    backend.ticket = LOST;
    await openTicket(atCounter);
    expect(findButton(CANCEL)).toBeNull();

    expect(
      screen.getByText("Only the owner can cancel an order that is on hold."),
    ).toBeTruthy();
  });
});

describe("a lost reply", () => {
  it("finds out that the order was cancelled", async () => {
    await openTicket({ isCounterStaff: true });
    backend.losesReplies = true;
    backend.canLoad = false;
    await cancelOrder();

    expect(section().textContent).toContain("Outcome unknown");
    expect(section().textContent).toContain("Don't work on the laundry");
    expect(isBlocked(CONFIRM_CANCEL)).toBe(true);
    expect(findButton("Record payment")).toBeNull();

    backend.canLoad = true;
    act(() => onlineManager.setOnline(false));
    act(() => onlineManager.setOnline(true));
    await screen.findByText("This order was cancelled");

    expect(screen.queryByText("Outcome unknown")).toBeNull();
    expect(backend.sent).toHaveLength(1);
  });

  it("stops the work only while the order may be cancelled", async () => {
    await openTicket({ canChangeProgress: true });
    backend.losesReplies = true;
    backend.canLoad = false;
    await cancelOrder();
    expect(isStartBlocked()).toBe(true);
    expect(screen.getByText(/may have just been cancelled/)).toBeTruthy();
  });

  it("warns that the total may have changed", async () => {
    await openTicket({ isCounterStaff: true, canChangeProgress: true });
    backend.losesReplies = true;
    backend.canLoad = false;
    await reweigh();

    expect(section().textContent).toContain("the total may have changed");

    expect(answerTo("Paid?")).toBe(
      "Total not known. Check before taking money",
    );

    expect(isStartBlocked()).toBe(false);
    expect(findButton("Record payment")).toBeNull();

    backend.canLoad = true;
    press("Check again");
    await settle();

    expect(section().textContent).toContain("The total is Rp53,000.");
    expect(isBlocked("Record payment")).toBe(false);
  });

  it("sends the same correction again with the same ID", async () => {
    await openTicket();
    backend.arrives = false;
    await reweigh();
    expect(section().textContent).toContain("The change was not saved");
    expect(field(WEIGHT).value).toBe("4");

    backend.arrives = true;
    await submit(SAVE);

    const [first, second] = backend.sent;

    expect(second).toEqual(first);
    expect(backend.ticket.corrections).toHaveLength(1);
  });
});

describe("a request that arrives after all", () => {
  it("keeps what was typed since, and says to start again", async () => {
    await openTicket();
    backend.arrives = false;
    await reweigh();
    expect(section().textContent).toContain("The change was not saved");
    type("Customer name", "Ibu Santi");

    const [late] = backend.sent;

    backend.ticket = correct(UNPAID, late as Sent);
    await refresh();

    expect(field("Customer name").value).toBe("Ibu Santi");
    expect(section().textContent).not.toContain("The correction was saved");
    expect(section().textContent).toContain("corrected after you opened this");
    expect(isBlocked(SAVE)).toBe(true);

    press("Go back");
    expect(section().textContent).toContain("The correction was saved");
    press(CORRECT);
    expect(field(WEIGHT).value).toBe("4");

    backend.arrives = true;
    type(WHY_CORRECT, "Misheard");
    type("Customer name", "Ibu Santi");
    await submit(SAVE);
    expect(screen.queryByLabelText(WEIGHT)).toBeNull();
    expect(backend.ticket.customerName).toBe("Ibu Santi");
  });
});

describe("what the owner can still change", () => {
  it.each([
    [
      "collected",
      {
        ...PAID,
        status: "collected",
        collection: {
          actionId: "collected",
          staffName: "Budi",
          collectedAt: "2026-12-25T07:30:00.000Z",
        },
      } satisfies Ticket,
      "This ticket has been collected",
    ],
  ])("says why a %s ticket stays as it is", async (_, ticket, reason) => {
    backend.ticket = ticket;
    await openTicket();
    expect(region("History").textContent).toContain(reason);
    expect([findButton(CORRECT), findButton(CANCEL)]).toEqual([null, null]);
  });

  it("020 A25: is only the cancellation once it is paid", async () => {
    backend.ticket = PAID;
    await openTicket();
    expect(findButton(CORRECT)).toBeNull();
    expect(region("History").textContent).toContain("has been paid, so it");
    expect(isBlocked(CANCEL)).toBe(false);
  });

  it("is on the designated phone in a shop with one", async () => {
    await openTicket({ operatingMode: "hybrid" });
    expect(region("History").textContent).toContain("designated phone");
    expect([findButton(CORRECT), findButton(CANCEL)]).toEqual([null, null]);
  });

  it("is hidden from staff who only do the laundry", async () => {
    await openTicket({ isOwnerAtShop: false });
    expect([findButton(CORRECT), findButton(CANCEL)]).toEqual([null, null]);
  });

  it("waits while disconnected and while saving", async () => {
    await openTicket({ isCounterStaff: true });
    act(() => onlineManager.setOnline(false));
    expect([isBlocked(CORRECT), isBlocked(CANCEL)]).toEqual([true, true]);
    act(() => onlineManager.setOnline(true));

    let release = () => {};

    backend.hold = new Promise((resolve) => {
      release = resolve;
    });

    await reweigh();
    expect(isBlocked(SAVE)).toBe(true);
    expect(findButton("Record payment")).toBeNull();
    await submit(SAVE);
    expect(backend.sent).toHaveLength(1);
    release();
    await settle();
    expect(isBlocked("Record payment")).toBe(false);
  });
});
