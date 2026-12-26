import { onlineManager, QueryClientProvider } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { AxiosError, type InternalAxiosRequestConfig } from "axios";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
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
} as const;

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
});

afterEach(() => {
  api.defaults.adapter = originalAdapter;
  onlineManager.setOnline(true);
  sessionStorage.clear();
});

function openIntake() {
  const queryClient = createQueryClient();

  // Retries are tested with the query client. Here they would only add delay.
  queryClient.setDefaultOptions({ queries: { retry: false } });

  function Page() {
    const [isOpen, setIsOpen] = useState(true);

    return (
      <>
        <button onClick={() => setIsOpen(!isOpen)}>Leave or return</button>
        {isOpen ? <Intake shop={SHOP} membershipId="ada" /> : null}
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
}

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

    press("Save ticket");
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
    press("Save ticket");
    await screen.findByRole("heading", { name: "Ticket saved" });
    press("New ticket");
    await fillInExample();

    await vi.waitFor(() =>
      expect(getButton("Save ticket").disabled).toBe(false),
    );

    press("Save ticket");
    await screen.findByRole("heading", { name: "Ticket saved" });

    const [first, second] = backend.sentTickets;

    expect(first?.actionId).not.toBe(second?.actionId);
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
    fireEvent.click(time("Tomorrow 17:00"));
    screen.getByText("Saturday 26 December 2026, 17:00 (Jakarta time)");
    press("Save ticket");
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
    press("Save ticket");
    await screen.findByText("Enter a date and time");
    expect(backend.sentTickets).toEqual([]);

    type("Time", "1430");
    fireEvent.blur(screen.getByLabelText("Time"));

    expect(screen.getByLabelText<HTMLInputElement>("Time").value).toBe("14:30");

    screen.getByText("Monday 28 December 2026, 14:30 (Jakarta time)");
    press("Save ticket");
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
    press("Save ticket");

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
    press("Save ticket");
    await screen.findByText("Enter the customer's name");
    expect(screen.getByText("Enter a date and time")).toBeTruthy();

    expect(
      screen.getByText("Enter a quantity for at least one service"),
    ).toBeTruthy();

    await fillInExample();
    press("Save ticket");
    await screen.findByRole("heading", { name: "Ticket saved" });
  });

  it("refuses a promise in the past", async () => {
    openIntake();
    await fillInExample();
    promise("25 December", "10:00");
    press("Save ticket");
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

    expect(getButton("Save ticket").disabled).toBe(true);
    expect(screen.getByText(/^Disconnected/)).toBeTruthy();

    // Submits the way the Enter key could, past the disabled button.
    await act(async () => {
      fireEvent.submit(getButton("Save ticket").closest("form")!);
      await Promise.resolve();
    });

    await act(async () => {
      onlineManager.setOnline(true);
      await new Promise((resolve) => setTimeout(resolve, 50));
    });

    expect(backend.sentTickets).toEqual([]);
    expect(getButton("Save ticket").disabled).toBe(false);
  });
});

describe("a save without a reply", () => {
  it("blocks saving until the lookup finds the ticket", async () => {
    let answer: (reply: Reply) => void = () => undefined;

    backend.saves = ["no reply"];
    backend.lookup = () => new Promise((resolve) => (answer = resolve));
    openIntake();
    await fillInExample();
    press("Save ticket");
    await screen.findByText("Outcome unknown");
    expect(getButton("Save ticket").disabled).toBe(true);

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
    press("Save ticket");
    await screen.findByRole("heading", { name: "Ticket saved" });
  });

  it("keeps the entries and the action ID when nothing was saved", async () => {
    backend.saves = ["no reply", SAVED];
    openIntake();
    await fillInExample();
    press("Save ticket");
    await screen.findByText("No save was found");

    expect(screen.getByLabelText<HTMLInputElement>("Customer name").value).toBe(
      "Ibu Sari",
    );

    press("Save ticket");
    await screen.findByRole("heading", { name: "Ticket saved" });

    const [first, second] = backend.sentTickets;

    expect(second).toEqual(first);
  });

  it("stays unknown while the lookup fails, and checks on reconnect", async () => {
    backend.saves = ["no reply"];
    backend.lookup = () => Promise.resolve("no reply");
    openIntake();
    await fillInExample();
    press("Save ticket");
    await screen.findByRole("button", { name: "Check again" });
    expect(getButton("Save ticket").disabled).toBe(true);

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
    press("Save ticket");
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
    press("Save ticket");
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
    getButton("Save ticket").click();
    getButton("Save ticket").click();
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
  press("Save ticket");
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
    press("Save ticket");

    const confirm = await screen.findByRole("button", {
      name: "Confirm Rp57,000 and save",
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
    press("Save ticket");
    await screen.findByRole("link", { name: "W-0007" });
    expect(getButton("Save ticket").disabled).toBe(true);
    press("This is another order");
    press("Save ticket");
    await screen.findByRole("heading", { name: "Ticket saved" });

    const [first, second] = backend.sentTickets;

    expect(second?.actionId).not.toBe(first?.actionId);
  });
});
