import {
  focusManager,
  onlineManager,
  QueryClientProvider,
} from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { AxiosError, type InternalAxiosRequestConfig } from "axios";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createQueryClient } from "@/lib/query-client";
import { api } from "@/lib/services/api/api";
import type { OperatingMode } from "@/lib/services/api/shop/shop.api";
import type {
  LineProgress,
  Ticket,
} from "@/lib/services/api/tickets/tickets.api";
import { PendingActionsNotice } from "./pending-actions-notice";
import {
  answerTo,
  inRouter,
  serviceButton,
  stopClock,
} from "@/lib/testing/ticket-page";
import { TicketView } from "./ticket-view";

const PENDING_KEY = "laundy.pending-collection.ticket-1";
const OTHER_ID = "0b2f3c1e-6a0b-4d5e-8f70-1a2b3c4d5e6f";
const HAND_OVER = "Hand over the laundry now";
const KEEP = "Outcome unknown. Don't hand over the laundry yet";

const line = (id: string, label: string, progress: LineProgress) => ({
  id,
  serviceId: id,
  label,
  unit: "piece" as const,
  quantity: 1,
  unitPriceIdr: 27_000,
  amountIdr: 27_000,
  progress,
  revision: 3,
  completedAt: progress === "ready" ? "2026-12-25T07:10:00.000Z" : null,
});

const PAYMENT = {
  actionId: "paid",
  amountIdr: 54_000,
  method: "cash" as const,
  hasPhoto: false,
  missingPhotoReason: null,
  staffName: "Budi",
  recordedAt: "2026-12-25T07:12:00.000Z",
};

const READY: Ticket = {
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
  lines: [line("bed", "Bed Cover", "ready"), line("rug", "Karpet", "ready")],
  changes: [],
  payment: PAYMENT,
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
  recovery: null,
  checks: [],
  messages: [],
};

const UNFINISHED: Ticket = {
  ...READY,
  status: "in_progress",
  readyAt: null,
  lines: [
    line("bed", "Bed Cover", "in_progress"),
    line("rug", "Karpet", "ready"),
  ],
};

const collectedBy = (staffName: string, actionId: string): Ticket => ({
  ...READY,
  status: "collected",
  collection: {
    actionId,
    staffName,
    collectedAt: "2026-12-25T07:15:00.000Z",
  },
});

type Sent = { url: string; actionId: string; membershipId: string };

/** Stands in for the network under the real Axios client. */
class FakeBackend {
  ticket = READY;
  sent: Sent[] = [];
  /** Whether requests reach the backend, and whether replies come back. */
  arrives = true;
  loses: "nothing" | "replies" | "replies and lookups" = "nothing";
  canLoad = true;
  /** Whether a request had already counted, and only its reply comes now. */
  isRepeat = false;
  /** Holds each reply to a change back until it resolves. */
  hold = Promise.resolve();
  /** Refuses changes with this code. */
  refusal: string | null = null;

  handle = async (config: InternalAxiosRequestConfig) => {
    const { method, url = "", data } = config;
    const reply = { status: 200, statusText: "", headers: {}, config };
    const lost = new AxiosError("Lost", AxiosError.ERR_NETWORK, config);

    const refuse = (status: number, code: string) =>
      new AxiosError("Failed", undefined, config, undefined, {
        ...reply,
        status,
        data: { error: { code, message: `Refused: ${code}`, details: {} } },
      });

    if (method === "post") {
      const body = JSON.parse(data as string) as Omit<Sent, "url">;

      this.sent.push({ ...body, url });

      if (this.refusal) {
        throw refuse(409, this.refusal);
      }

      if (url.endsWith("/progress")) {
        await this.hold;

        return { ...reply, data: { data: READY } };
      }

      if (this.arrives) {
        this.ticket = url.endsWith("/payment")
          ? { ...this.ticket, payment: PAYMENT }
          : collectedBy("Ada", body.actionId);
      }

      if (!this.arrives || this.loses !== "nothing") {
        throw lost;
      }

      const { ticket, isRepeat } = this;

      await this.hold;

      return { ...reply, data: { data: { ...ticket, isRepeat } } };
    }

    if (url.startsWith("/actions/")) {
      if (this.loses === "replies and lookups") {
        throw lost;
      }

      if (url !== `/actions/${this.ticket.collection?.actionId}`) {
        throw refuse(404, "NOT_FOUND");
      }

      return { ...reply, data: { data: { ticket: this.ticket } } };
    }

    if (!this.canLoad) {
      throw lost;
    }

    return { ...reply, data: { data: this.ticket } };
  };
}

const originalAdapter = api.defaults.adapter;
let backend: FakeBackend;

stopClock();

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

type Staff = {
  isCounterStaff?: boolean;
  canChangeProgress?: boolean;
  operatingMode?: OperatingMode;
};

async function openTicket({
  isCounterStaff = true,
  canChangeProgress = false,
  operatingMode = "web",
}: Staff = {}) {
  const queryClient = createQueryClient();

  // Retries are tested with the query client. Here they would only add delay.
  queryClient.setDefaultOptions({ queries: { retry: false } });

  const page = render(
    <QueryClientProvider client={queryClient}>
      {inRouter(
        <TicketView
          reference="W-0001"
          membershipId="ada"
          canChangeProgress={canChangeProgress}
          isCounterStaff={isCounterStaff}
          isOwnerAtShop={false}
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

  return page;
}

const button = (name: string) => screen.getByRole("button", { name });
const isDisabled = (name: string) => button(name).ariaDisabled === "true";
const press = (name: string) => fireEvent.click(button(name), { detail: 1 });
const work = () => screen.getByRole("region", { name: "What to do" });

/** What can be pressed, apart from the history. */
const listButtons = () =>
  screen
    .getAllByRole("button")
    .map(({ textContent }) => textContent)
    .filter((name) => !name?.startsWith("History"));

const box = () => screen.getByRole("checkbox", { name: /W-0001 is on/ });

const settle = () =>
  act(() => new Promise((resolve) => setTimeout(resolve, 50)));

function returnToTab() {
  act(() => {
    focusManager.setFocused(false);
    focusManager.setFocused(true);
  });
}

function compareAndConfirm() {
  press("Start collection");
  fireEvent.click(box());
  press("Confirm collection");
}

describe("confirming a collection", () => {
  it("says to hand over the laundry once the server accepted it", async () => {
    await openTicket();
    expect(answerTo("Hand over?")).toBe("Yes. Compare the number first");
    compareAndConfirm();
    expect(screen.queryByText(HAND_OVER)).toBeNull();
    await screen.findByText(HAND_OVER);

    expect(answerTo("Collected?")).toMatch(/^Yes. Confirmed by Ada at 14:/);
    expect(screen.getByRole("link", { name: "New ticket" })).toBeTruthy();

    expect(screen.getByText("Collected by the customer")).toBeTruthy();
    expect(listButtons()).toEqual(["Print nota"]);

    expect(backend.sent).toEqual([
      {
        url: "/tickets/ticket-1/collection",
        actionId: expect.any(String) as string,
        membershipId: "ada",
      },
    ]);

    expect(sessionStorage.length).toBe(0);
  });

  it("needs the ticket and bags to be compared first", async () => {
    await openTicket();
    press("Start collection");
    expect(document.activeElement).toBe(box());
    expect(isDisabled("Confirm collection")).toBe(true);
    expect(screen.getByText("Tick the box to continue.")).toBeTruthy();
    press("Confirm collection");
    await settle();
    expect(backend.sent).toEqual([]);

    fireEvent.click(box());
    expect(isDisabled("Confirm collection")).toBe(false);
    press("Cancel");
    press("Start collection");

    // Another customer's laundry would need another comparison.
    expect(isDisabled("Confirm collection")).toBe(true);
    expect(backend.sent).toEqual([]);
  });

  it("doesn't say so again to a duplicated tab", async () => {
    backend.isRepeat = true;
    await openTicket();
    compareAndConfirm();
    await screen.findByText("This collection had been recorded");
    expect(screen.queryByText(HAND_OVER)).toBeNull();
  });

  it("isn't undone by the late reply to an earlier change", async () => {
    let answer = () => {};

    backend.ticket = UNFINISHED;
    await openTicket({ canChangeProgress: true });
    backend.hold = new Promise((resolve) => (answer = resolve));
    fireEvent.click(serviceButton("Finish Bed Cover"), { detail: 1 });
    backend.ticket = READY;
    returnToTab();
    await screen.findByRole("button", { name: "Start collection" });

    const finishing = backend.hold;

    backend.hold = Promise.resolve();
    compareAndConfirm();
    await screen.findByText(HAND_OVER);
    answer();
    await finishing;
    await settle();

    expect(answerTo("Collected?")).toMatch(/^Yes/);
  });

  it("can't be cancelled or sent twice while it is being sent", async () => {
    let answer = () => {};

    backend.hold = new Promise((resolve) => (answer = resolve));
    await openTicket();
    compareAndConfirm();

    expect(isDisabled("Cancel")).toBe(true);
    expect(isDisabled("Confirm collection")).toBe(true);
    expect(screen.getByText("Saving…")).toBeTruthy();
    answer();
    await screen.findByText(HAND_OVER);
  });

  it("ignores the second half of a double-click", async () => {
    await openTicket();
    fireEvent.click(button("Start collection"), { detail: 2 });
    expect(screen.queryByRole("checkbox")).toBeNull();
    press("Start collection");
    fireEvent.click(box());
    fireEvent.click(button("Confirm collection"), { detail: 2 });
    await settle();
    expect(backend.sent).toEqual([]);
  });

  it("shows since when it was collected, not since when it was ready", async () => {
    backend.ticket = collectedBy("Budi", OTHER_ID);
    await openTicket();

    expect(answerTo("Collected?")).toBe("Yes. Confirmed by Budi at 14:15");
  });

  it("names what is unfinished, whether or not it is paid", async () => {
    backend.ticket = { ...UNFINISHED, payment: null };
    await openTicket();

    expect(answerTo("Ready?")).toMatch(/^Not yet\. 1 of \d left: Bed Cover$/);
    expect(answerTo("Hand over?")).toBe("No, wait. Finish the Bed Cover first");

    expect(screen.queryByRole("button", { name: /collection/ })).toBeNull();
  });

  it("asks for the payment first, then goes on without a reload", async () => {
    backend.ticket = { ...READY, payment: null };
    await openTicket();

    expect(answerTo("Paid?")).toBe("Not yet. Rp54,000 to pay");
    expect(answerTo("Hand over?")).toBe("No, wait. Take the payment first");

    expect(screen.queryByRole("button", { name: /collection/ })).toBeNull();

    press("Record payment");
    fireEvent.click(screen.getByRole("radio", { name: "Cash" }));
    press("Yes, record payment");
    await screen.findByRole("button", { name: "Start collection" });
    compareAndConfirm();
    await screen.findByText(HAND_OVER);

    expect(backend.sent.map(({ url }) => url)).toEqual([
      "/tickets/ticket-1/payment",
      "/tickets/ticket-1/collection",
    ]);
  });

  it("only shows the state to staff who don't hand over laundry", async () => {
    await openTicket({ isCounterStaff: false });

    expect(answerTo("Hand over?")).toBe("Yes. Compare the number first");
    expect(listButtons()).toEqual(["Print nota", "Print bag paper"]);
  });

  it.each<OperatingMode>(["mobile", "hybrid"])(
    "names the designated phone in a %s shop",
    async (operatingMode) => {
      await openTicket({ operatingMode });

      expect(work().textContent).toContain("designated phone");
      expect(listButtons()).toEqual(["Print nota", "Print bag paper"]);
    },
  );
});

describe("a ticket that was already collected", () => {
  it("offers nothing and doesn't say to hand anything over", async () => {
    backend.ticket = collectedBy("Budi", OTHER_ID);
    await openTicket({ canChangeProgress: true });

    expect(answerTo("Collected?")).toBe("Yes. Confirmed by Budi at 14:15");
    expect(listButtons()).toEqual(["Print nota"]);
    expect(screen.queryByText(/hand/i)).toBeNull();
  });

  it("warns the second of two people who confirm", async () => {
    await openTicket();
    backend.ticket = collectedBy("Budi", OTHER_ID);
    backend.refusal = "ALREADY_COLLECTED";
    compareAndConfirm();
    await screen.findByText("Don't hand anything over");

    expect(answerTo("Hand over?")).toBe("No. Collected already, at 14:15");
    expect(screen.queryByText(HAND_OVER)).toBeNull();
    expect(listButtons()).toEqual(["Print nota"]);
  });

  it("warns them even if the ticket can't be loaded again", async () => {
    await openTicket();
    backend.canLoad = false;
    backend.refusal = "ALREADY_COLLECTED";
    compareAndConfirm();
    await screen.findByText("Don't hand anything over");

    expect(work().textContent).toContain("Collected already");
    expect(within(work()).queryAllByRole("button")).toEqual([]);
  });

  it("takes no more work, also from a page that is still open", async () => {
    await openTicket({ isCounterStaff: false, canChangeProgress: true });
    backend.ticket = collectedBy("Budi", OTHER_ID);
    backend.refusal = "ALREADY_COLLECTED";
    press("Reopen Bed Cover");

    fireEvent.change(screen.getByLabelText(/Why is Bed Cover/), {
      target: { value: "Still damp" },
    });

    fireEvent.click(screen.getAllByRole("button", { name: /Reopen Bed/ })[0]!);
    await screen.findByText("Refused: ALREADY_COLLECTED");
    expect(answerTo("Collected?")).toMatch(/^Yes/);
    expect(listButtons()).toEqual(["Print nota"]);
  });
});

it("shows the ticket as it is now when a service was reopened", async () => {
  await openTicket();
  backend.ticket = UNFINISHED;
  backend.refusal = "NOT_READY";
  compareAndConfirm();
  await screen.findByText(/left: Bed Cover/);

  expect(work().textContent).toContain("Don't hand over the laundry yet");
  expect(work().textContent).toContain("Refused: NOT_READY");
});

it("drops a refusal once its reason is gone", async () => {
  await openTicket();
  backend.ticket = { ...READY, payment: null };
  backend.refusal = "NOT_PAID";
  compareAndConfirm();
  await screen.findByText("Refused: NOT_PAID");
  backend.refusal = null;
  press("Record payment");
  fireEvent.click(screen.getByRole("radio", { name: "Cash" }));
  press("Yes, record payment");
  await screen.findByRole("button", { name: "Start collection" });
  expect(screen.queryByText("Refused: NOT_PAID")).toBeNull();
});

describe("a collection without a reply", () => {
  it("says who confirmed it when the lookup finds it", async () => {
    backend.loses = "replies";
    await openTicket();
    compareAndConfirm();
    await screen.findByText("This collection had been recorded");

    expect(answerTo("Collected?")).toMatch(/^Yes. Confirmed by Ada/);

    expect(work().textContent).toContain(
      "If the laundry is still here, hand it over now. If the customer already has it, there is nothing left to do.",
    );

    expect(screen.queryByText(HAND_OVER)).toBeNull();
    expect(backend.sent).toHaveLength(1);
  });

  it("keeps the laundry at the counter through a reload", async () => {
    backend.loses = "replies and lookups";

    const page = await openTicket();

    compareAndConfirm();
    await screen.findByRole("button", { name: "Check again" });
    expect(screen.getByText(KEEP)).toBeTruthy();
    expect(within(work()).queryAllByRole("button")).toHaveLength(1);
    expect(Object.keys(sessionStorage)).toEqual([PENDING_KEY]);

    page.unmount();

    const collected = backend.ticket;

    backend.ticket = READY;
    await openTicket();
    await screen.findByRole("button", { name: "Check again" });
    expect(screen.getByText(KEEP)).toBeTruthy();

    backend.ticket = collected;
    backend.loses = "nothing";
    press("Check again");
    await screen.findByText("This collection had been recorded");
    expect(backend.sent).toHaveLength(1);
    expect(sessionStorage.length).toBe(0);
  });

  it("recognises its own collection when the reload already shows it", async () => {
    backend.ticket = collectedBy("Ada", OTHER_ID);

    sessionStorage.setItem(
      PENDING_KEY,
      JSON.stringify({
        shopId: "shop-a",
        ticketId: "ticket-1",
        reference: "W-0001",
        actionId: OTHER_ID,
      }),
    );

    await openTicket();
    expect(screen.getByText("This collection had been recorded")).toBeTruthy();
  });

  it("recognises it when a refresh brings the answer", async () => {
    backend.loses = "replies and lookups";
    await openTicket();
    compareAndConfirm();
    await screen.findByRole("button", { name: "Check again" });
    returnToTab();
    await screen.findByText("This collection had been recorded");
  });

  it("uses the same action ID again when nothing was recorded", async () => {
    backend.arrives = false;
    await openTicket();
    compareAndConfirm();
    await screen.findByText(/The collection was not recorded/);

    expect(work().textContent).toContain("Don't hand over the laundry yet");

    backend.arrives = true;
    press("Start collection");

    expect(work().textContent).toContain("Don't hand over the laundry yet");

    fireEvent.click(box());
    press("Confirm collection");
    await screen.findByText(HAND_OVER);

    const [first, second] = backend.sent;

    expect(second).toEqual(first);
  });

  it("warns when a colleague's collection is found instead", async () => {
    await openTicket();
    backend.arrives = false;
    backend.ticket = collectedBy("Budi", OTHER_ID);
    compareAndConfirm();
    await screen.findByText("Don't hand anything over");
  });

  it("is pointed out on other pages until the ticket is opened", async () => {
    backend.loses = "replies and lookups";

    const page = await openTicket();

    compareAndConfirm();
    await screen.findByRole("button", { name: "Check again" });
    page.unmount();

    const router = createRouter({
      routeTree: createRootRoute({
        component: () => <PendingActionsNotice shopId="shop-a" />,
      }),
      history: createMemoryHistory(),
    });

    render(<RouterProvider router={router as never} />);
    await screen.findByText("Check a collection");
    expect(screen.queryByText("Check a payment")).toBeNull();

    expect(
      screen.getByRole("link", { name: "W-0001" }).getAttribute("href"),
    ).toBe("/tickets/W-0001");
  });
});

it("neither sends nor queues a collection while disconnected", async () => {
  await openTicket();
  press("Start collection");
  fireEvent.click(box());
  act(() => onlineManager.setOnline(false));
  expect(isDisabled("Confirm collection")).toBe(true);
  expect(screen.getByText(/No collection can be confirmed/)).toBeTruthy();
  press("Confirm collection");
  press("Cancel");
  expect(isDisabled("Start collection")).toBe(true);
  act(() => onlineManager.setOnline(true));
  await settle();
  expect(backend.sent).toEqual([]);
  expect(isDisabled("Start collection")).toBe(false);
});

it("keeps the keyboard focus beside the collection", async () => {
  await openTicket();
  press("Start collection");
  button("Cancel").focus();
  press("Cancel");
  expect(document.activeElement).toBe(button("Start collection"));
  press("Start collection");
  fireEvent.click(box());
  button("Confirm collection").focus();
  press("Confirm collection");
  await screen.findByText(HAND_OVER);

  await waitFor(() =>
    expect(work().contains(document.activeElement)).toBe(true),
  );
});
