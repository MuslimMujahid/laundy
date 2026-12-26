import {
  focusManager,
  onlineManager,
  QueryClientProvider,
} from "@tanstack/react-query";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { AxiosError, type InternalAxiosRequestConfig } from "axios";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createQueryClient } from "@/lib/query-client";
import { api } from "@/lib/services/api/api";
import type { OperatingMode } from "@/lib/services/api/shop/shop.api";
import type {
  Payment,
  PaymentMethod,
  Ticket,
} from "@/lib/services/api/tickets/tickets.api";
import { JPEG, pictureFile, stubPictures } from "@/lib/testing/fake-pictures";
import {
  answerTo,
  inRouter,
  openHistory,
  serviceButton,
  stopClock,
} from "@/lib/testing/ticket-page";
import { Intake } from "./intake";
import { TicketView } from "./ticket-view";

const PENDING_KEY = "laundy.pending-payment.ticket-1";
const PENDING_INTAKE_KEY = "laundy.pending-intake.shop-a";
const INTAKE_ID = "0b2f3c1e-6a0b-4d5e-8f70-1a2b3c4d5e6f";

const UNPAID: Ticket = {
  id: "ticket-1",
  reference: "W-0001",
  customerName: "Ibu Sari",
  customerPhone: "0812 3456",
  intakeAt: "2026-12-25T07:00:00.000Z",
  promisedAt: "2099-12-28T07:00:00.000Z",
  timeZone: "Asia/Jakarta",
  totalIdr: 54_000,
  status: "received",
  readyAt: null,
  lines: [
    {
      id: "bed",
      serviceId: "bed",
      label: "Bed Cover",
      unit: "piece",
      quantity: 1,
      unitPriceIdr: 54_000,
      amountIdr: 54_000,
      progress: "received",
      revision: 1,
      completedAt: null,
    },
  ],
  changes: [],
  payment: null,
  collection: null,
  holds: [],
  revision: 1,
  corrections: [],
  cancellation: null,
  recovery: null,
  checks: [],
  messages: [],
};

const paidBy = (
  staffName: string,
  actionId: string,
  evidence: Partial<Payment> = {},
): Ticket => ({
  ...UNPAID,
  payment: {
    actionId,
    amountIdr: 54_000,
    method: "cash",
    hasPhoto: false,
    missingPhotoReason: null,
    staffName,
    recordedAt: "2026-12-25T07:12:00.000Z",
    ...evidence,
  },
});

/** The reply to a start that was saved before any payment. */
const STARTED: Ticket = {
  ...UNPAID,
  changes: [
    {
      actionId: "start",
      lineId: "bed",
      kind: "start",
      reason: null,
      staffName: "Ada",
      changedAt: "2026-12-25T07:05:00.000Z",
    },
  ],
};

/** After the owner corrected the weight. */
const CORRECTED: Ticket = {
  ...UNPAID,
  totalIdr: 61_000,
  revision: 2,
  corrections: [
    {
      actionId: "correction",
      revision: 2,
      reason: "Weighed again",
      before: { ...UNPAID, totalIdr: 54_000 },
      after: { ...UNPAID, totalIdr: 61_000 },
      lines: [],
      staffName: "Ibu Rina",
      correctedAt: "2026-12-25T07:20:00.000Z",
    },
  ],
};

const CANCELLED: Ticket = {
  ...UNPAID,
  status: "cancelled",
  cancellation: {
    actionId: "cancellation",
    reason: "Changed their mind",
    staffName: "Ibu Rina",
    cancelledAt: "2026-12-25T07:20:00.000Z",
  },
};

type SentPayment = {
  actionId: string;
  membershipId: string;
  amountIdr: number;
  method: PaymentMethod;
  photo?: string;
  missingPhotoReason?: string;
};

/** Stands in for the network under the real Axios client. */
class FakeBackend {
  ticket = UNPAID;
  sent: SentPayment[] = [];
  /** Holds each payment's reply back until it resolves. */
  hold = Promise.resolve();
  /** Holds the next answer to a lookup or load back until it resolves. */
  slowRead: Promise<void> | null = null;
  /** False while the ticket can't be loaded. */
  canLoad = true;
  holdProgress = Promise.resolve();
  /** Whether requests reach the backend, and whether replies come back. */
  arrives = true;
  loses: "nothing" | "replies" | "replies and lookups" = "nothing";
  onPayment: () => void = () => undefined;
  /** Refuses payments with this code. */
  refusal: string | null = null;
  refusalStatus = 409;

  handle = async (config: InternalAxiosRequestConfig) => {
    const { method, url, data } = config;
    const reply = { status: 200, statusText: "", headers: {}, config };
    const lost = new AxiosError("Lost", AxiosError.ERR_NETWORK, config);

    const refuse = (status: number, code: string) =>
      new AxiosError("Failed", undefined, config, undefined, {
        ...reply,
        status,
        data: { error: { code, message: `Refused: ${code}`, details: {} } },
      });

    if (method === "post" && url === "/tickets/ticket-1/payment") {
      const body = JSON.parse(data as string) as SentPayment;

      this.sent.push(body);
      this.onPayment();
      await this.hold;

      if (this.refusal) {
        throw refuse(this.refusalStatus, this.refusal);
      }

      if (this.ticket.cancellation) {
        throw refuse(409, "CANCELLED");
      }

      if (body.amountIdr !== this.ticket.totalIdr) {
        throw refuse(400, "BAD_REQUEST");
      }

      if (this.arrives) {
        this.ticket = paidBy("Ada", body.actionId, {
          method: body.method,
          hasPhoto: body.photo !== undefined,
          missingPhotoReason: body.missingPhotoReason ?? null,
        });
      }

      if (!this.arrives || this.loses !== "nothing") {
        throw lost;
      }

      return { ...reply, data: { data: this.ticket } };
    }

    const ticketWhenAsked = this.ticket;

    if (method === "get" && this.slowRead) {
      const { slowRead } = this;

      this.slowRead = null;
      await slowRead;
    }

    if (method === "get" && url?.startsWith("/actions/")) {
      const actionId = url.slice("/actions/".length);

      if (this.loses === "replies and lookups") {
        throw lost;
      }

      if (![this.ticket.payment?.actionId, INTAKE_ID].includes(actionId)) {
        throw refuse(404, "NOT_FOUND");
      }

      return { ...reply, data: { data: { ticket: this.ticket } } };
    }

    if (method === "get" && url === "/tickets/by-reference/W-0001") {
      if (!this.canLoad) {
        throw lost;
      }

      return { ...reply, data: { data: ticketWhenAsked } };
    }

    if (method === "post" && url?.endsWith("/progress")) {
      await this.holdProgress;

      return { ...reply, data: { data: STARTED } };
    }

    if (method === "get" && url?.endsWith("/photo")) {
      const [payment] = this.sent;

      return { ...reply, data: { data: { jpeg: payment?.photo } } };
    }

    if (method === "get" && url === "/rates/current") {
      return { ...reply, data: { data: { version: 1, services: [] } } };
    }

    throw new Error(`Unexpected request: ${method} ${url}`);
  };
}

const originalAdapter = api.defaults.adapter;
let backend: FakeBackend;

stopClock();
stubPictures();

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

function open(page: React.ReactNode) {
  const queryClient = createQueryClient();

  // Retries are tested with the query client. Here they would only add delay.
  queryClient.setDefaultOptions({ queries: { retry: false } });

  return render(
    <QueryClientProvider client={queryClient}>
      {inRouter(page)}
    </QueryClientProvider>,
  );
}

async function openTicket(
  isCounterStaff = true,
  operatingMode: OperatingMode = "web",
  canChangeProgress = false,
) {
  const page = open(
    <TicketView
      reference="W-0001"
      membershipId="ada"
      canChangeProgress={canChangeProgress}
      isCounterStaff={isCounterStaff}
      isOwnerAtShop={false}
      shop={{ id: "shop-a", operatingMode }}
    />,
  );

  await screen.findByRole("heading", { name: "Ticket W-0001" });

  return page;
}

/** Opens the ticket, and does this once the ticket itself has been asked for. */
async function openTicketDuring(prepare: () => void) {
  const { handle } = backend;

  api.defaults.adapter = (config) => {
    if (config.url?.startsWith("/actions/")) {
      prepare();
    }

    return handle(config);
  };

  await openTicket();
}

const PAID = "Paid?";
const work = () => screen.getByRole("region", { name: "What to do" });

/** What can be pressed, apart from the history. */
const listButtons = () =>
  screen
    .getAllByRole("button")
    .map(({ textContent }) => textContent)
    .filter((name) => !name?.startsWith("History"));

const button = (name: string) =>
  screen.getByRole<HTMLButtonElement>("button", { name });

const press = (name: string) => fireEvent.click(button(name), { detail: 1 });
const isDisabled = (name: string) => button(name).ariaDisabled === "true";

const choose = (method: string) =>
  fireEvent.click(screen.getByRole("radio", { name: method }));

function ask(method = "Cash") {
  press("Record payment");
  choose(method);
}

function askAndConfirm() {
  ask();
  press("Yes, record payment");
}

const pendingPayments = () =>
  Object.keys(sessionStorage).filter((key) =>
    key.startsWith("laundy.pending-payment."),
  );

function returnToTab() {
  act(() => {
    focusManager.setFocused(false);
    focusManager.setFocused(true);
  });
}

const settle = () =>
  act(() => new Promise((resolve) => setTimeout(resolve, 50)));

describe("recording a payment", () => {
  it("asks first, then shows who recorded it and when", async () => {
    await openTicket();
    expect(answerTo(PAID)).toBe("Not yet. Rp54,000 to pay");
    ask();

    expect(
      screen.getByRole("group", {
        name: "Have you received Rp54,000 in full?",
      }),
    ).toBeTruthy();

    expect(backend.sent).toEqual([]);
    press("Yes, record payment");
    await screen.findByText("Paid Rp54,000 in cash");

    expect(answerTo(PAID)).toMatch(/^Yes. Rp54,000 in cash to Ada at 14:/);

    expect(screen.queryByRole("button", { name: /payment/ })).toBeNull();

    expect(backend.sent).toEqual([
      {
        actionId: expect.any(String) as string,
        membershipId: "ada",
        amountIdr: 54_000,
        method: "cash",
      },
    ]);

    expect(sessionStorage.length).toBe(0);
  });

  it("sends nothing when staff cancel", async () => {
    await openTicket();
    press("Record payment");
    press("Cancel");
    await settle();

    expect(button("Record payment")).toBeTruthy();
    expect(backend.sent).toEqual([]);
    expect(sessionStorage.length).toBe(0);
  });

  it("offers nothing on a ticket that is already paid", async () => {
    backend.ticket = paidBy("Budi", "a");
    await openTicket();

    expect(answerTo(PAID)).toMatch(/^Yes. Rp54,000 in cash to Budi/);
    expect(screen.queryByRole("button", { name: /payment/ })).toBeNull();
  });

  it("shows only the status to staff who don't take payments", async () => {
    await openTicket(false);

    expect(answerTo(PAID)).toBe("Not yet. Rp54,000 to pay");
    expect(listButtons()).toEqual([]);
  });

  it.each<OperatingMode>(["mobile", "hybrid"])(
    "names the designated phone in a %s shop",
    async (operatingMode) => {
      await openTicket(true, operatingMode);

      expect(work().textContent).toContain("designated phone");
      expect(listButtons()).toEqual([]);
    },
  );

  it("is up to date after a load that started before it", async () => {
    let answer = () => {};

    await openTicket();
    backend.slowRead = new Promise((resolve) => (answer = resolve));
    returnToTab();
    await waitFor(() => expect(backend.slowRead).toBeNull());
    askAndConfirm();
    await screen.findByText("Paid Rp54,000 in cash");
    answer();
    await settle();

    expect(answerTo(PAID)).toMatch(/^Yes/);
  });

  it("isn't undone by the late reply to an earlier change", async () => {
    let answer = () => {};

    backend.holdProgress = new Promise((resolve) => (answer = resolve));
    await openTicket(true, "web", true);
    fireEvent.click(serviceButton("Start Bed Cover"), { detail: 1 });
    askAndConfirm();
    await screen.findByText("Paid Rp54,000 in cash");
    answer();
    await screen.findByText("Saved: Started Bed Cover.");

    expect(answerTo(PAID)).toMatch(/^Yes/);
  });
});

describe("right after a ticket is saved", () => {
  /** Opens the saved page by looking up a save whose reply was lost. */
  async function openSavedTicket() {
    sessionStorage.setItem(
      PENDING_INTAKE_KEY,
      JSON.stringify({ shopId: "shop-a", actionId: INTAKE_ID }),
    );

    const page = openIntake();

    await screen.findByRole("heading", { name: "Ticket saved" });

    return page;
  }

  it("a payment can be recorded there", async () => {
    await openSavedTicket();
    askAndConfirm();

    await waitFor(() => screen.getByText(/^Paid in cash to Ada at 14:/));

    expect(backend.sent).toHaveLength(1);
  });

  it("018 A10: the nota is one press away", async () => {
    await openSavedTicket();

    expect(
      screen.getByRole("link", { name: "Print nota" }).getAttribute("href"),
    ).toBe("/tickets/W-0001/nota");
  });

  it("a payment by a colleague shows up", async () => {
    await openSavedTicket();
    await settle();
    backend.ticket = paidBy("Budi", "a");
    returnToTab();

    await waitFor(() => screen.getByText(/^Paid in cash to Budi at 14:/));
  });

  it("says when the ticket can't be loaded again", async () => {
    await openSavedTicket();
    await settle();
    expect(screen.queryByText(/Last confirmed/)).toBeNull();
    backend.canLoad = false;
    returnToTab();
    await screen.findByText(/Last confirmed/);
  });

  it("an unknown payment is still pointed out after a reload", async () => {
    const page = await openSavedTicket();

    backend.loses = "replies and lookups";
    askAndConfirm();
    await screen.findByRole("button", { name: "Check again" });
    page.unmount();
    openIntake();
    await screen.findByText("Check a payment");

    expect(
      screen.getByRole("link", { name: "W-0001" }).getAttribute("href"),
    ).toBe("/tickets/W-0001");

    // The ticket itself was saved, so staff can take in the next one.
    expect(screen.queryByText("Outcome unknown")).toBeNull();
  });

  it("a payment refused after staff moved on is pointed out", async () => {
    let answer = () => {};

    await openSavedTicket();
    backend.hold = new Promise((resolve) => (answer = resolve));
    backend.refusal = "BAD_REQUEST";
    askAndConfirm();
    press("New ticket");
    answer();
    await screen.findByText("Check a payment");
    await settle();
    expect(pendingPayments()).toEqual([PENDING_KEY]);
  });

  it("says nothing about payments of another shop", async () => {
    sessionStorage.setItem(
      PENDING_KEY,
      JSON.stringify({
        shopId: "shop-b",
        ticketId: "ticket-1",
        reference: "W-0001",
        actionId: INTAKE_ID,
      }),
    );

    openIntake();
    await screen.findByRole("heading", { name: "New ticket" });
    expect(screen.queryByText("Check a payment")).toBeNull();
  });
});

function openIntake() {
  return open(
    <Intake
      shop={{
        id: "shop-a",
        name: "Shop A",
        timeZone: "Asia/Jakarta",
        operatingMode: "web",
        sendsWhatsapp: false,
      }}
      membershipId="ada"
    />,
  );
}

/** Adds a photo to the question that is open. */
async function addPhoto() {
  const input = document.querySelector("input[type=file]");

  if (!input) {
    throw new Error("The page doesn't ask for a photo");
  }

  fireEvent.change(input, { target: { files: [pictureFile()] } });
  await screen.findByRole("img");
}

describe("how the customer paid", () => {
  it("has to be chosen before the payment can be recorded", async () => {
    await openTicket();
    press("Record payment");

    const chosen = screen
      .getAllByRole("radio")
      .filter(({ ariaChecked }) => ariaChecked === "true");

    expect(chosen).toEqual([]);
    expect(isDisabled("Yes, record payment")).toBe(true);
    screen.getByText("Choose how the customer paid first.");

    press("Yes, record payment");
    await settle();
    expect(backend.sent).toEqual([]);

    choose("Cash");
    expect(isDisabled("Yes, record payment")).toBe(false);
  });

  it("is sent with the photo, which the history can open", async () => {
    await openTicket();
    ask("QRIS");
    expect(isDisabled("Yes, record payment")).toBe(true);
    screen.getByText("Add the photo first.");
    await addPhoto();
    press("Yes, record payment");
    await screen.findByText("Paid Rp54,000 by QRIS");

    expect(backend.sent).toMatchObject([{ method: "qris", photo: JPEG }]);
    expect(answerTo(PAID)).toMatch(/^Yes. Rp54,000 by QRIS to Ada at 14:/);
    expect(screen.queryByRole("img")).toBeNull();

    openHistory();
    press("View photo of the payment for W-0001");

    const photo = await screen.findByRole("img");

    expect(photo.getAttribute("src")).toBe(`data:image/jpeg;base64,${JPEG}`);
  });

  it("shows why there is no photo", async () => {
    await openTicket();
    ask("Transfer");
    press("No photo");

    fireEvent.change(screen.getByLabelText("Why is there no photo?"), {
      target: { value: "Camera is broken" },
    });

    press("Yes, record payment");
    await screen.findByText("Paid Rp54,000 by transfer");
    screen.getByText("No photo: Camera is broken");
    expect(backend.sent[0]).not.toHaveProperty("photo");
  });

  it("doesn't open the photo for staff who only do the laundry", async () => {
    backend.ticket = paidBy("Budi", "a", { method: "qris", hasPhoto: true });
    await openTicket(false);
    openHistory();
    screen.getByText("With a photo");
    expect(screen.queryByRole("button", { name: /photo/ })).toBeNull();
  });

  it("says nothing about the method of an older payment", async () => {
    backend.ticket = paidBy("Budi", "a", { method: null });
    await openTicket();
    expect(answerTo(PAID)).toMatch(/^Yes. Rp54,000 to Budi/);
  });

  it("keeps the photo after an attempt that wasn't recorded", async () => {
    backend.arrives = false;
    await openTicket();
    ask("QRIS");
    await addPhoto();
    press("Yes, record payment");
    await screen.findByText("The payment was not recorded");

    // Nothing that a customer showed may stay on a shared computer.
    expect(Object.values(sessionStorage).join()).not.toContain(JPEG);

    backend.arrives = true;
    press("Record payment");
    screen.getByRole("img");
    press("Yes, record payment");
    await screen.findByText("Paid Rp54,000 by QRIS");

    const [first, second] = backend.sent;

    expect(second).toEqual(first);
  });

  it("explains at once that the photo can't be stored", async () => {
    backend.refusal = "PHOTO_STORAGE_UNAVAILABLE";
    backend.refusalStatus = 503;
    await openTicket();
    ask("QRIS");
    await addPhoto();
    press("Yes, record payment");
    await screen.findByText("Refused: PHOTO_STORAGE_UNAVAILABLE");
    expect(screen.queryByText("Outcome unknown")).toBeNull();

    // Cash doesn't need the storage.
    backend.refusal = null;
    askAndConfirm();
    await screen.findByText("Paid Rp54,000 in cash");
    expect(backend.sent[1]).not.toHaveProperty("photo");
  });

  it("forgets the photo when staff cancel", async () => {
    await openTicket();
    ask("QRIS");
    await addPhoto();
    press("Cancel");
    ask("QRIS");
    expect(screen.queryByRole("img")).toBeNull();
  });

  it("forgets the photo of an amount that was corrected", async () => {
    await openTicket();
    ask("QRIS");
    await addPhoto();
    backend.ticket = CORRECTED;
    returnToTab();

    await vi.waitFor(() =>
      expect(answerTo(PAID)).toBe("Not yet. Rp61,000 to pay"),
    );

    ask("QRIS");
    expect(screen.queryByRole("img")).toBeNull();
  });
});

describe("pressing for too long", () => {
  it("doesn't answer the question with a double-click", async () => {
    await openTicket();
    ask();
    fireEvent.click(button("Yes, record payment"), { detail: 2 });
    await settle();

    expect(backend.sent).toEqual([]);
  });

  it.each(["Record payment", "Cancel"])(
    "ignores the second half of a double-click on %s",
    async (name) => {
      await openTicket();

      if (name === "Cancel") {
        press("Record payment");
      }

      fireEvent.click(button(name), { detail: 2 });
      expect(button(name)).toBeTruthy();
    },
  );

  it("doesn't answer the question while Enter is held down", async () => {
    await openTicket();
    press("Record payment");

    // The browser presses the button again unless this event is cancelled.
    const isAllowed = fireEvent.keyDown(button("Yes, record payment"), {
      key: "Enter",
      repeat: true,
    });

    expect(isAllowed).toBe(false);
  });

  it("sends one request for two clicks at once", async () => {
    await openTicket();
    ask();

    act(() => {
      button("Yes, record payment").click();
      button("Yes, record payment").click();
    });

    await screen.findByText("Paid Rp54,000 in cash");
    expect(backend.sent).toHaveLength(1);
  });

  it("can't be cancelled once it was sent", async () => {
    let answer = () => {};

    backend.hold = new Promise((resolve) => (answer = resolve));
    await openTicket();
    askAndConfirm();

    expect(isDisabled("Cancel")).toBe(true);
    expect(isDisabled("Yes, record payment")).toBe(true);
    expect(screen.getByText("Saving…")).toBeTruthy();
    answer();
    await screen.findByText("Paid Rp54,000 in cash");
  });
});

describe("a payment without a reply", () => {
  it("shows Paid when the lookup finds it", async () => {
    backend.loses = "replies";
    await openTicket();
    askAndConfirm();
    await screen.findByText("Paid Rp54,000 in cash");

    expect(backend.sent).toHaveLength(1);
    expect(sessionStorage.length).toBe(0);
  });

  it("stays unknown through a reload until a lookup answers", async () => {
    backend.loses = "replies and lookups";

    const page = await openTicket();

    // The page still has the ticket from before the payment.
    askAndConfirm();
    await screen.findByRole("button", { name: "Check again" });
    expect(screen.getByText("Outcome unknown")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /record/i })).toBeNull();

    // Only IDs and the reference are kept, so a shared computer never stores customer details.
    expect(Object.keys(sessionStorage)).toEqual([PENDING_KEY]);

    expect(JSON.parse(sessionStorage.getItem(PENDING_KEY) ?? "")).toEqual({
      shopId: "shop-a",
      reference: "W-0001",
      ticketId: "ticket-1",
      actionId: backend.sent[0]?.actionId,
    });

    page.unmount();
    backend.ticket = UNPAID;
    await openTicket();
    await screen.findByRole("button", { name: "Check again" });
    expect(screen.queryByRole("button", { name: /record/i })).toBeNull();

    backend.ticket = paidBy("Ada", backend.sent[0]?.actionId ?? "");
    backend.loses = "nothing";
    press("Check again");
    await screen.findByText("Paid Rp54,000 in cash");
    expect(backend.sent).toHaveLength(1);
    expect(sessionStorage.length).toBe(0);
  });

  it("offers nothing after a reload before the lookup answers", async () => {
    let answer = () => {};

    sessionStorage.setItem(
      PENDING_KEY,
      JSON.stringify({
        shopId: "shop-a",
        ticketId: "ticket-1",
        reference: "W-0001",
        actionId: INTAKE_ID,
      }),
    );

    await openTicketDuring(() => {
      backend.slowRead = new Promise((resolve) => (answer = resolve));
    });

    expect(answerTo(PAID)).toBe("Not known yet. Check before asking again");
    expect(isDisabled("Checking…")).toBe(true);
    expect(screen.queryByRole("button", { name: /record/i })).toBeNull();
    answer();
  });

  it("has stored its action ID before the request is sent", async () => {
    let storedWhenSent: string[] = [];

    await openTicket();
    backend.onPayment = () => (storedWhenSent = pendingPayments());
    askAndConfirm();
    await screen.findByText("Paid Rp54,000 in cash");
    expect(storedWhenSent).toEqual([PENDING_KEY]);
  });

  it("shows a colleague's payment when its own wasn't recorded", async () => {
    await openTicket();
    backend.arrives = false;
    backend.ticket = paidBy("Budi", "a");
    askAndConfirm();

    await waitFor(() =>
      expect(answerTo(PAID)).toMatch(/^Yes. Rp54,000 in cash to Budi/),
    );
  });

  it("checks again by itself after a reconnect", async () => {
    backend.arrives = false;
    backend.loses = "replies and lookups";
    await openTicket();
    askAndConfirm();
    await screen.findByRole("button", { name: "Check again" });
    act(() => onlineManager.setOnline(false));
    backend.loses = "nothing";
    act(() => onlineManager.setOnline(true));

    // Loading the ticket again wouldn't tell staff this.
    await screen.findByText("The payment was not recorded");
    expect(backend.sent).toHaveLength(1);
  });

  it("uses the same action ID again when nothing was recorded", async () => {
    backend.arrives = false;
    await openTicket();
    askAndConfirm();
    await screen.findByText("The payment was not recorded");
    backend.arrives = true;
    askAndConfirm();
    await screen.findByText("Paid Rp54,000 in cash");

    const [first, second] = backend.sent;

    expect(second).toEqual(first);
  });
});

describe("a refused payment", () => {
  it("shows the payment that a colleague recorded first", async () => {
    await openTicket();
    backend.ticket = paidBy("Budi", "a");
    backend.refusal = "ALREADY_PAID";
    askAndConfirm();
    await screen.findByText("This ticket had already been paid");

    expect(answerTo(PAID)).toMatch(/^Yes. Rp54,000 in cash to Budi/);
    expect(screen.queryByRole("button", { name: /payment/ })).toBeNull();
    expect(sessionStorage.length).toBe(0);
  });

  it("never asks for the money when the payment can't be shown", async () => {
    await openTicket();
    backend.canLoad = false;
    backend.refusal = "ALREADY_PAID";
    askAndConfirm();
    await screen.findByText("This ticket had already been paid");

    expect(answerTo(PAID)).toBe("Not known yet. Check before asking again");
    expect(screen.queryByRole("button", { name: /payment/ })).toBeNull();
  });

  it("says why and can be tried again", async () => {
    backend.refusal = "BAD_REQUEST";
    await openTicket();
    askAndConfirm();
    await screen.findByText("Refused: BAD_REQUEST");
    expect(sessionStorage.length).toBe(0);
    backend.refusal = null;
    askAndConfirm();
    await screen.findByText("Paid Rp54,000 in cash");
  });
});

it("neither sends nor queues a payment while disconnected", async () => {
  await openTicket();
  act(() => onlineManager.setOnline(false));
  expect(isDisabled("Record payment")).toBe(true);

  expect(
    screen.getAllByText(/^(Disconnected. )?Nothing can be changed until/)
      .length,
  ).toBeGreaterThan(0);

  fireEvent.click(button("Record payment"));
  expect(screen.queryByRole("group")).toBeNull();

  // Also when the connection is lost after the question was asked.
  act(() => onlineManager.setOnline(true));
  ask();
  act(() => onlineManager.setOnline(false));
  press("Yes, record payment");
  act(() => onlineManager.setOnline(true));
  await settle();
  expect(backend.sent).toEqual([]);
});

it("keeps the keyboard focus beside the payment", async () => {
  await openTicket();
  button("Record payment").focus();
  press("Record payment");

  expect(document.activeElement).toBe(
    screen.getByRole("radio", { name: "Cash" }),
  );

  choose("Cash");
  button("Yes, record payment").focus();
  press("Yes, record payment");
  await screen.findByText("Paid Rp54,000 in cash");
  expect(document.activeElement).toBe(work());
});

describe("a ticket that the owner changes meanwhile", () => {
  const QUESTION = /Have you received/;

  it("asks again when the total was corrected before staff confirm", async () => {
    await openTicket();
    press("Record payment");
    button("Cancel").focus();
    backend.ticket = CORRECTED;
    returnToTab();

    await vi.waitFor(() =>
      expect(answerTo(PAID)).toBe("Not yet. Rp61,000 to pay"),
    );

    // Nobody may agree to an amount that changed under their finger.
    expect(screen.queryByRole("group", { name: QUESTION })).toBeNull();
    expect(document.activeElement).toBe(work());

    askAndConfirm();
    await settle();
    expect(backend.sent).toMatchObject([{ amountIdr: 61_000 }]);
  });

  it("shows the new total after the old amount was refused", async () => {
    await openTicket();
    ask();
    backend.ticket = CORRECTED;
    press("Yes, record payment");

    await screen.findByText("Refused: BAD_REQUEST");

    expect(answerTo(PAID)).toBe("Not yet. Rp61,000 to pay");
    expect(backend.sent).toMatchObject([{ amountIdr: 54_000 }]);
    expect(backend.ticket.payment).toBeNull();
  });

  it("doesn't ask by itself when the total changes back", async () => {
    await openTicket();
    ask();
    backend.ticket = CORRECTED;
    returnToTab();

    await vi.waitFor(() =>
      expect(answerTo(PAID)).toBe("Not yet. Rp61,000 to pay"),
    );

    backend.ticket = {
      ...CORRECTED,
      totalIdr: 54_000,
      revision: 3,
      corrections: CORRECTED.corrections.map((correction) => ({
        ...correction,
        correctedAt: "2026-12-25T07:25:00.000Z",
      })),
    };

    returnToTab();

    await vi.waitFor(() =>
      expect(answerTo(PAID)).toBe("Not yet. Rp54,000 to pay"),
    );

    expect(screen.queryByRole("group", { name: QUESTION })).toBeNull();
  });

  it("tells staff to give the money back after a cancellation", async () => {
    await openTicket();
    ask();
    backend.ticket = CANCELLED;
    press("Yes, record payment");
    await screen.findByText("Your payment was not recorded");
    expect(work().textContent).toContain("give it back");
  });

  it("offers no payment once the order is cancelled", async () => {
    backend.ticket = CANCELLED;
    await openTicket();

    screen.getByText(/^Don't work on it or take a payment/);
    expect(screen.queryByRole("button", { name: /payment/ })).toBeNull();
  });

  it("stops asking to check a payment that can no longer count", async () => {
    backend.arrives = false;
    await openTicket();
    askAndConfirm();
    await screen.findByText(/Record it again/);
    expect(pendingPayments()).toHaveLength(1);

    backend.ticket = CANCELLED;
    returnToTab();
    await screen.findByText("This order was cancelled");

    expect(work().textContent).toContain("give it back");
    expect(pendingPayments()).toEqual([]);
  });
});
