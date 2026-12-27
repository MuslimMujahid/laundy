import { onlineManager, QueryClientProvider } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { AxiosError, type InternalAxiosRequestConfig } from "axios";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ShopSession } from "@/lib/services/api/shop/shop.api";
import { createQueryClient } from "@/lib/query-client";
import { api } from "@/lib/services/api/api";
import { promise, stopClock } from "@/lib/testing/ticket-page";
import { Intake } from "./intake";

const SHOP = {
  id: "shop-a",
  name: "Shop A",
  timeZone: "Asia/Jakarta",
  operatingMode: "web",
  sendsWhatsapp: false,
  language: "en",
  offersDelivery: false,
  offersPickup: false,
  hasOpenPickups: false,
} as const;

const SAVE = "Save and print";
const STORAGE_KEY = "laundy.pending-intake.shop-a";
const PENDING_ID = "0b2f3c1e-6a0b-4d5e-8f70-1a2b3c4d5e6f";

const TICKET = {
  id: "ticket-1",
  reference: "W-0001",
  customerName: "Ibu Sari",
  customerPhone: null,
  intakeAt: "2026-12-25T07:00:00.000Z",
  promisedAt: "2026-12-28T07:00:00.000Z",
  timeZone: "Asia/Jakarta",
  totalIdr: 54_000,
  status: "received",
  readyAt: null,
  lines: [],
  changes: [],
  payment: null,
  collection: null,
  holds: [],
  revision: 1,
  corrections: [],
  discount: null,
  cancellation: null,
  recovery: null,
  checks: [],
  messages: [],
};

type Reply = { status: number; data: unknown } | "no reply";

function rates(version: number, washing: number): Reply {
  return {
    status: 200,
    data: {
      data: {
        version,
        promos: [],
        deliveryFees: null,
        services: [
          {
            serviceId: "bed",
            label: "Bed Cover",
            unit: "piece",
            amountIdr: 25_000,
          },
          {
            serviceId: "wash",
            label: "Cuci Setrika",
            unit: "kg",
            amountIdr: washing,
          },
          {
            serviceId: "iron",
            label: "Setrika Saja",
            unit: "kg",
            amountIdr: 4000,
          },
        ],
      },
    },
  };
}

function refusal(status: number, code: string, details = {}): Reply {
  return { status, data: { error: { code, message: code, details } } };
}

const SAVED: Reply = { status: 201, data: { data: TICKET } };
const FOUND: Reply = { status: 200, data: { data: { ticket: TICKET } } };
const NOT_FOUND = refusal(404, "NOT_FOUND");

type SentTicket = {
  actionId: string;
  rateListVersion: number;
  promisedAt: string;
  lines: unknown[];
  payment?: unknown;
};

/** Stands in for the network under the real Axios client. */
class FakeBackend {
  rates: Reply = rates(1, 7000);
  /** Answers to each save, in order. */
  saves: (Reply | Promise<Reply>)[] = [];
  lookup: () => Promise<Reply> = () => Promise.resolve(NOT_FOUND);
  sentTickets: SentTicket[] = [];
  lookedUp: string[] = [];

  handle = async (config: InternalAxiosRequestConfig) => {
    const reply = await this.route(config);

    if (reply === "no reply") {
      throw new AxiosError("Network Error", AxiosError.ERR_NETWORK, config);
    }

    const response = { ...reply, statusText: "", headers: {}, config };

    if (reply.status >= 400) {
      throw new AxiosError("Failed", undefined, config, undefined, response);
    }

    return response;
  };

  private route({ method, url, data }: InternalAxiosRequestConfig) {
    if (method === "get" && url === "/rates/current") {
      return this.rates;
    }

    if (method === "get" && url === "/tickets/by-reference/W-0001") {
      return { status: 200, data: { data: TICKET } };
    }

    if (method === "get" && url === "/shop-details") {
      return {
        status: 200,
        data: {
          data: {
            version: 0,
            address: null,
            phone: null,
            terms: null,
            setAt: null,
            staffName: null,
          },
        },
      };
    }

    if (method === "post" && url === "/customers/search") {
      return { status: 200, data: { data: [] } };
    }

    if (method === "get" && url?.startsWith("/actions/")) {
      this.lookedUp.push(url.slice("/actions/".length));

      return this.lookup();
    }

    const reply = this.saves.shift();

    if (method === "post" && url === "/tickets" && reply) {
      this.sentTickets.push(JSON.parse(data as string) as SentTicket);

      return reply;
    }

    throw new Error(`Unexpected request: ${method} ${url}`);
  }
}

const originalAdapter = api.defaults.adapter;
let backend: FakeBackend;

stopClock();

beforeEach(() => {
  backend = new FakeBackend();
  api.defaults.adapter = backend.handle;
  print.mockReset();
  vi.stubGlobal("print", print);
});

afterEach(() => {
  api.defaults.adapter = originalAdapter;
  onlineManager.setOnline(true);
  sessionStorage.clear();
  vi.unstubAllGlobals();
});

const print = vi.fn();

function openIntake(shop: ShopSession["shop"] = SHOP) {
  const queryClient = createQueryClient();

  // Retries are tested with the query client. Here they would only add delay.
  queryClient.setDefaultOptions({ queries: { retry: false } });

  function Page() {
    const [isOpen, setIsOpen] = useState(true);

    return (
      <>
        <button onClick={() => setIsOpen(!isOpen)}>Leave or return</button>
        {isOpen ? <Intake shop={shop} membershipId="ada" /> : null}
      </>
    );
  }

  const router = createRouter({
    routeTree: createRootRoute({ component: Page }),
    history: createMemoryHistory(),
  });

  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router as never} />
    </QueryClientProvider>,
  );
}

function type(label: RegExp | string, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

/** Fills in the Rp54,000 order from PRD section 4. */
async function fillInExample() {
  await screen.findByLabelText("Customer name");
  type("Customer name", "Ibu Sari");
  promise("28 December", "14:00");
  type(/Cuci Setrika/, "3");
  type(/Bed Cover/, "1");
  type(/Setrika Saja/, "2");
  pays("On collection");
}

const pays = (when: "Now" | "On collection") =>
  fireEvent.click(screen.getByRole("radio", { name: when }));

function getButton(name: string) {
  return screen.getByRole<HTMLButtonElement>("button", { name });
}

function press(name: string) {
  fireEvent.click(getButton(name));
}

describe("a save that succeeds", () => {
  it("sends the quote once and shows the reference", async () => {
    backend.saves = [SAVED];
    openIntake();
    await fillInExample();

    expect(screen.getByText("Rp54,000", { selector: "output" })).toBeTruthy();

    press(SAVE);
    await screen.findByRole("heading", { name: "Ticket saved" });

    expect(backend.sentTickets).toEqual([
      {
        actionId: expect.stringMatching(/^[0-9a-f-]{36}$/) as string,
        membershipId: "ada",
        rateListVersion: 1,
        customerName: "Ibu Sari",
        whatsappUpdates: false,
        promisedAt: "2026-12-28T07:00:00.000Z",
        lines: [
          { serviceId: "bed", quantity: 1 },
          { serviceId: "wash", quantity: 300 },
          { serviceId: "iron", quantity: 200 },
        ],
      },
    ]);

    expect(sessionStorage.length).toBe(0);
  });

  it("uses a new action ID for the next ticket", async () => {
    backend.saves = [SAVED, SAVED];
    openIntake();
    await fillInExample();
    press(SAVE);
    await screen.findByRole("heading", { name: "Ticket saved" });
    press("New ticket");
    await fillInExample();

    await vi.waitFor(() => expect(getButton(SAVE).disabled).toBe(false));

    press(SAVE);
    await screen.findByRole("heading", { name: "Ticket saved" });

    const [first, second] = backend.sentTickets;

    expect(first?.actionId).not.toBe(second?.actionId);
  });
});

describe("020: paying now or on collection", () => {
  const save = async (name = SAVE) => {
    press(name);
    await screen.findByRole("heading", { name: "Ticket saved" });
  };

  it("A18: has to be answered, and starts without an answer", async () => {
    openIntake();
    await screen.findByLabelText("Customer name");

    expect(
      within(screen.getByRole("radiogroup", { name: "When do they pay?" }))
        .getAllByRole("radio")
        .map(({ ariaChecked }) => ariaChecked),
    ).toEqual(["false", "false"]);

    press(SAVE);
    await screen.findByText("Ask the customer, then choose one");
    expect(backend.sentTickets).toEqual([]);
  });

  it("A18: sends the payment together with the ticket", async () => {
    backend.saves = [SAVED];
    openIntake();
    await fillInExample();
    pays("Now");
    press("Rp54,000 received, save and print");
    await screen.findByText("Choose how the customer paid first.");
    expect(backend.sentTickets).toEqual([]);

    fireEvent.click(screen.getByRole("radio", { name: "Cash" }));
    await save("Rp54,000 received, save and print");

    expect(backend.sentTickets).toHaveLength(1);

    expect(backend.sentTickets[0]?.payment).toEqual({
      amountIdr: 54_000,
      method: "cash",
    });
  });

  it("A18: needs a photo of a transfer, or a reason", async () => {
    backend.saves = [SAVED];
    openIntake();
    await fillInExample();
    pays("Now");
    fireEvent.click(screen.getByRole("radio", { name: "QRIS" }));
    press("Rp54,000 received, save and print");
    await screen.findByText("Add the photo first.");
    expect(backend.sentTickets).toEqual([]);

    press("No photo");
    type("Why is there no photo?", "The camera is broken");
    await save("Rp54,000 received, save and print");

    expect(backend.sentTickets[0]?.payment).toEqual({
      amountIdr: 54_000,
      method: "qris",
      missingPhotoReason: "The camera is broken",
    });
  });

  it("A18: sends no payment after a change of mind", async () => {
    backend.saves = [SAVED];
    openIntake();
    await fillInExample();
    pays("Now");
    fireEvent.click(screen.getByRole("radio", { name: "Cash" }));
    pays("On collection");
    await save();
    expect(backend.sentTickets[0]).not.toHaveProperty("payment");
  });

  it("A19: asks for the new amount after a rate change", async () => {
    backend.saves = [refusal(409, "RATES_CHANGED"), SAVED];
    openIntake();
    await fillInExample();
    pays("Now");
    fireEvent.click(screen.getByRole("radio", { name: "Cash" }));
    backend.rates = rates(2, 8000);
    press("Rp54,000 received, save and print");

    await screen.findByRole("button", {
      name: "Rp57,000 received, save and print",
    });

    expect(backend.sentTickets).toHaveLength(1);
    await save("Rp57,000 received, save and print");

    expect(backend.sentTickets[1]?.payment).toMatchObject({
      amountIdr: 57_000,
    });
  });

  it.each(["mobile", "hybrid"] as const)(
    "A18: isn't asked in a %s shop, where a phone takes the money",
    async (operatingMode) => {
      backend.saves = [SAVED];
      openIntake({ ...SHOP, operatingMode });
      await screen.findByLabelText("Customer name");
      expect(screen.queryByText("When do they pay?")).toBeNull();
      type("Customer name", "Ibu Sari");
      promise("28 December", "14:00");
      type(/Bed Cover/, "1");
      await save();
      expect(backend.sentTickets[0]).not.toHaveProperty("payment");
    },
  );
});

describe("020: the papers of a new ticket", () => {
  const papers = () =>
    screen
      .queryAllByRole("article")
      .map((paper) => paper.getAttribute("aria-label"));

  const BOTH = ["Nota W-0001", "For the laundry bag W-0001"];

  it("A22: come out by themselves, once", async () => {
    backend.saves = [SAVED];
    openIntake();
    await fillInExample();
    press(SAVE);
    await vi.waitFor(() => expect(print).toHaveBeenCalledTimes(1));
    expect(papers()).toEqual(BOTH);

    act(() => void window.dispatchEvent(new Event("afterprint")));
    act(() => onlineManager.setOnline(false));
    act(() => onlineManager.setOnline(true));
    await screen.findByRole("button", { name: "Print again" });
    expect(print).toHaveBeenCalledTimes(1);

    press("Print again");
    await vi.waitFor(() => expect(print).toHaveBeenCalledTimes(2));
  });

  it("A22: stay in the printer when staff save without them", async () => {
    backend.saves = [SAVED];
    openIntake();
    await fillInExample();
    press("Save without printing");
    await screen.findByText("Write this on the bag");
    await act(() => new Promise((resolve) => setTimeout(resolve, 50)));
    expect(print).not.toHaveBeenCalled();

    press("Print papers");
    await vi.waitFor(() => expect(print).toHaveBeenCalledTimes(1));
    expect(papers()).toEqual(BOTH);
  });

  it("A22: also come out after a lost reply, but not after a reload", async () => {
    backend.saves = ["no reply"];
    backend.lookup = () => Promise.resolve(FOUND);
    openIntake();
    await fillInExample();
    press(SAVE);
    await vi.waitFor(() => expect(print).toHaveBeenCalledTimes(1));

    cleanup();
    print.mockReset();

    sessionStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ shopId: "shop-a", actionId: PENDING_ID }),
    );

    openIntake();
    await screen.findByText("Write this on the bag");
    await act(() => new Promise((resolve) => setTimeout(resolve, 50)));
    expect(print).not.toHaveBeenCalled();
  });
});

describe("014 A6: a promise", () => {
  const time = (name: string) => screen.getByRole("radio", { name });

  it("takes one press for the usual times", async () => {
    backend.saves = [SAVED];
    openIntake();
    await screen.findByLabelText("Customer name");

    expect(
      within(screen.getByRole("radiogroup", { name: "Promised for" }))
        .getAllByRole("radio")
        .map(({ textContent }) => textContent),
    ).toEqual([
      "Today 20:00",
      "Tomorrow 12:00",
      "Tomorrow 17:00",
      "Sunday 17:00",
      "Other time",
    ]);

    type("Customer name", "Ibu Sari");
    type(/Bed Cover/, "1");
    pays("On collection");
    fireEvent.click(time("Tomorrow 17:00"));
    screen.getByText("Saturday 26 December 2026, 17:00 (Jakarta time)");
    press(SAVE);
    await screen.findByRole("heading", { name: "Ticket saved" });

    expect(backend.sentTickets[0]?.promisedAt).toBe("2026-12-26T10:00:00.000Z");
  });

  it("no longer offers a time that has passed", async () => {
    // 20:00 at the shop.
    vi.setSystemTime("2026-12-25T13:00:00.000Z");
    openIntake();
    await screen.findByLabelText("Customer name");
    expect(screen.queryByRole("radio", { name: "Today 20:00" })).toBeNull();
    time("Tomorrow 12:00");
  });

  it("can be any other time, once it is complete", async () => {
    backend.saves = [SAVED];
    openIntake();
    await fillInExample();
    type("Time", "14.");
    press(SAVE);
    await screen.findByText("Enter a date and time");
    expect(backend.sentTickets).toEqual([]);

    type("Time", "1430");
    fireEvent.blur(screen.getByLabelText("Time"));

    expect(screen.getByLabelText<HTMLInputElement>("Time").value).toBe("14:30");

    screen.getByText("Monday 28 December 2026, 14:30 (Jakarta time)");
    press(SAVE);
    await screen.findByRole("heading", { name: "Ticket saved" });

    expect(backend.sentTickets[0]?.promisedAt).toBe("2026-12-28T07:30:00.000Z");
  });
});

describe("invalid entries", () => {
  it.each([
    [/Cuci Setrika/, "3.005", /at most 2 decimals/],
    [/Bed Cover/, "1.5", /whole number of pieces/],
  ])("%s refuses %s beside the field", async (label, value, message) => {
    openIntake();
    await fillInExample();
    type(label, value);
    press(SAVE);

    const error = await screen.findByText(message);
    const input = screen.getByLabelText(label);

    expect(input.getAttribute("aria-invalid")).toBe("true");
    expect(input.getAttribute("aria-describedby")).toContain(error.id);
    expect(backend.sentTickets).toEqual([]);
  });

  it("reports a missing name, time and quantity, then accepts a correction", async () => {
    backend.saves = [SAVED];
    openIntake();
    await screen.findByLabelText("Customer name");
    press(SAVE);
    await screen.findByText("Enter the customer's name");
    expect(screen.getByText("Enter a date and time")).toBeTruthy();

    expect(
      screen.getByText("Enter a quantity for at least one service"),
    ).toBeTruthy();

    await fillInExample();
    press(SAVE);
    await screen.findByRole("heading", { name: "Ticket saved" });
  });

  it("refuses a promise in the past", async () => {
    openIntake();
    await fillInExample();
    promise("25 December", "10:00");
    press(SAVE);
    await screen.findByText("Choose a time later than now");
    expect(backend.sentTickets).toEqual([]);
  });
});

describe("while disconnected", () => {
  it("never sends or queues a save", async () => {
    backend.saves = [SAVED];
    openIntake();
    await fillInExample();
    act(() => onlineManager.setOnline(false));

    expect(getButton(SAVE).disabled).toBe(true);
    expect(screen.getByText(/^Disconnected/)).toBeTruthy();

    // Submits the way the Enter key could, past the disabled button.
    await act(async () => {
      fireEvent.submit(getButton(SAVE).closest("form")!);
      await Promise.resolve();
    });

    await act(async () => {
      onlineManager.setOnline(true);
      await new Promise((resolve) => setTimeout(resolve, 50));
    });

    expect(backend.sentTickets).toEqual([]);
    expect(getButton(SAVE).disabled).toBe(false);
  });
});

describe("a save without a reply", () => {
  it("blocks saving until the lookup finds the ticket", async () => {
    let answer: (reply: Reply) => void = () => undefined;

    backend.saves = ["no reply"];
    backend.lookup = () => new Promise((resolve) => (answer = resolve));
    openIntake();
    await fillInExample();
    press(SAVE);
    await screen.findByText("Outcome unknown");
    expect(getButton(SAVE).disabled).toBe(true);

    // Only IDs are kept, so a shared computer never stores customer details.
    expect(Object.keys(sessionStorage)).toEqual([STORAGE_KEY]);

    expect(JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? "")).toEqual({
      shopId: "shop-a",
      actionId: backend.sentTickets[0]?.actionId,
    });

    answer(FOUND);
    await screen.findByRole("heading", { name: "Ticket saved" });
    expect(backend.sentTickets).toHaveLength(1);
    expect(sessionStorage.length).toBe(0);
  });

  it.each([
    ["a server error", refusal(502, "UNKNOWN")],
    ["a broken connection", "no reply" as const],
  ])("treats %s as unknown", async (_, reply) => {
    backend.saves = [reply];
    backend.lookup = () => Promise.resolve(FOUND);
    openIntake();
    await fillInExample();
    press(SAVE);
    await screen.findByRole("heading", { name: "Ticket saved" });
  });

  it("keeps the entries and the action ID when nothing was saved", async () => {
    backend.saves = ["no reply", SAVED];
    openIntake();
    await fillInExample();
    press(SAVE);
    await screen.findByText("No save was found");

    expect(screen.getByLabelText<HTMLInputElement>("Customer name").value).toBe(
      "Ibu Sari",
    );

    press(SAVE);
    await screen.findByRole("heading", { name: "Ticket saved" });

    const [first, second] = backend.sentTickets;

    expect(second).toEqual(first);
  });

  it("stays unknown while the lookup fails, and checks on reconnect", async () => {
    backend.saves = ["no reply"];
    backend.lookup = () => Promise.resolve("no reply");
    openIntake();
    await fillInExample();
    press(SAVE);
    await screen.findByRole("button", { name: "Check again" });
    expect(getButton(SAVE).disabled).toBe(true);

    act(() => onlineManager.setOnline(false));
    backend.lookup = () => Promise.resolve(FOUND);
    act(() => onlineManager.setOnline(true));
    await screen.findByRole("heading", { name: "Ticket saved" });
  });
});

describe("a reload during a save", () => {
  beforeEach(() => {
    sessionStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ shopId: "shop-a", actionId: PENDING_ID }),
    );
  });

  it("shows the ticket that was saved", async () => {
    backend.lookup = () => Promise.resolve(FOUND);
    openIntake();
    await screen.findByRole("heading", { name: "Ticket saved" });
    expect(backend.lookedUp).toEqual([PENDING_ID]);
    expect(sessionStorage.length).toBe(0);
  });

  it("shows no form until the lookup answers", async () => {
    backend.lookup = () => Promise.resolve("no reply");
    openIntake();
    await screen.findByRole("button", { name: "Check again" });
    expect(screen.queryByLabelText("Customer name")).toBeNull();
  });

  it("reuses the pending action ID when nothing was saved", async () => {
    backend.saves = [SAVED];
    openIntake();
    await screen.findByText("No save was found");
    await fillInExample();
    press(SAVE);
    await screen.findByRole("heading", { name: "Ticket saved" });
    expect(backend.sentTickets[0]?.actionId).toBe(PENDING_ID);
  });
});

describe("leaving the page during a save", () => {
  it.each([
    ["the save is answered", SAVED],
    ["its lookup finds the ticket", "no reply" as const],
  ])("still shows the ticket on return after %s", async (_, reply) => {
    let answer: () => void = () => undefined;
    const answered = new Promise<void>((resolve) => (answer = resolve));

    backend.saves = [answered.then(() => reply)];
    backend.lookup = () => Promise.resolve(FOUND);
    openIntake();
    await fillInExample();
    press(SAVE);
    await screen.findByText("Saving…");
    press("Leave or return");
    answer();
    await act(() => new Promise((resolve) => setTimeout(resolve, 50)));
    press("Leave or return");

    // An empty form here would invite staff to save the order a second time.
    await screen.findByRole("heading", { name: "Ticket saved" });
    expect(backend.sentTickets).toHaveLength(1);
  });
});

it("uses one action ID for two clicks at once", async () => {
  backend.saves = [SAVED, SAVED];
  openIntake();
  await fillInExample();

  act(() => {
    getButton(SAVE).click();
    getButton(SAVE).click();
  });

  await screen.findByRole("heading", { name: "Ticket saved" });

  expect(
    new Set(backend.sentTickets.map(({ actionId }) => actionId)).size,
  ).toBe(1);
});

it("says when a saved ticket was last confirmed once disconnected", async () => {
  backend.saves = [SAVED];
  openIntake();
  await fillInExample();
  press(SAVE);
  await screen.findByRole("heading", { name: "Ticket saved" });
  expect(screen.queryByText(/Last confirmed/)).toBeNull();
  act(() => onlineManager.setOnline(false));
  expect(screen.getByText(/Last confirmed/)).toBeTruthy();
});

describe("a refused save", () => {
  it("asks staff to confirm the total after a rate change", async () => {
    backend.saves = [refusal(409, "RATES_CHANGED"), SAVED];
    openIntake();
    await fillInExample();
    backend.rates = rates(2, 8000);
    press(SAVE);

    const confirm = await screen.findByRole("button", {
      name: "Confirm Rp57,000, save and print",
    });

    expect(screen.getByLabelText<HTMLInputElement>("Customer name").value).toBe(
      "Ibu Sari",
    );

    expect(backend.sentTickets).toHaveLength(1);
    fireEvent.click(confirm);
    await screen.findByRole("heading", { name: "Ticket saved" });
    expect(backend.sentTickets[1]?.rateListVersion).toBe(2);
  });

  it("points to the earlier ticket when its action ID was reused", async () => {
    backend.saves = [
      refusal(409, "ACTION_CONTENT_MISMATCH", { reference: "W-0007" }),
      SAVED,
    ];

    openIntake();
    await fillInExample();
    press(SAVE);
    await screen.findByRole("link", { name: "W-0007" });
    expect(getButton(SAVE).disabled).toBe(true);
    press("This is another order");
    press(SAVE);
    await screen.findByRole("heading", { name: "Ticket saved" });

    const [first, second] = backend.sentTickets;

    expect(second?.actionId).not.toBe(first?.actionId);
  });
});
