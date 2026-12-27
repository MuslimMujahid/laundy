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
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { AxiosError, type InternalAxiosRequestConfig } from "axios";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TicketView } from "@/components/tickets/ticket-view";
import { createQueryClient } from "@/lib/query-client";
import { api } from "@/lib/services/api/api";
import { settle } from "@/lib/testing/settle";
import { ShopLayout } from "./shop-layout";

type Reply = { status: number; data: unknown } | "no reply";

function sessionOf(
  membershipId: string,
  shopId = "shop-a",
  roles = ["counter"],
): Reply {
  return {
    status: 200,
    data: {
      data: {
        shop: {
          id: shopId,
          name: shopId,
          timeZone: "Asia/Jakarta",
          operatingMode: "web",
          sendsWhatsapp: false,
          offersDelivery: false,
        },
        membershipId,
        staffName: "Bu Ratna",
        roles,
        context: "shop",
        computerName: "Counter",
        idleMinutes: null,
        secondFactor: false,
        recoveries: [],
      },
    },
  };
}

const TICKET = {
  status: 200,
  data: {
    data: {
      id: "ticket-1",
      reference: "W-0001",
      customerName: "Ibu Sari",
      customerPhone: null,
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
      discount: null,
      delivery: null,
      fee: null,
      pickup: null,
      deliveryChanges: [],
      trips: [],
      outAt: null,
      cancellation: null,
      recoveries: [],
      checks: [],
      messages: [],
    },
  },
};

const refusal = (status: number): Reply => ({
  status,
  data: { error: { code: "REFUSED", message: "Refused", details: {} } },
});

const originalAdapter = api.defaults.adapter;
let replies: Record<string, Reply>;

beforeEach(() => {
  replies = {
    "/shop-session": sessionOf("ada"),
    "/tickets/by-reference/W-0001": TICKET,
  };

  api.defaults.adapter = (config: InternalAxiosRequestConfig) => {
    const reply = replies[config.url ?? ""];

    if (!reply) {
      throw new Error(`Unexpected request: ${config.url}`);
    }

    if (reply === "no reply") {
      return Promise.reject(
        new AxiosError("Network Error", AxiosError.ERR_NETWORK, config),
      );
    }

    const response = { ...reply, statusText: "", headers: {}, config };

    return reply.status < 400
      ? Promise.resolve(response)
      : Promise.reject(
          new AxiosError("Failed", undefined, config, undefined, response),
        );
  };

  // jsdom can't load another page, and reports that on the console.
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

afterEach(() => {
  api.defaults.adapter = originalAdapter;
  focusManager.setFocused(undefined);
  onlineManager.setOnline(true);
  vi.restoreAllMocks();
});

function renderTicket() {
  const queryClient = createQueryClient();

  queryClient.setDefaultOptions({ queries: { retry: false } });

  const router = createRouter({
    routeTree: createRootRoute({
      component: () => (
        <ShopLayout>
          {() => (
            <TicketView
              reference="W-0001"
              membershipId="ada"
              canChangeProgress
              isCounterStaff
              isOwnerAtShop={false}
              shop={{
                id: "shop-a",
                name: "Melati",
                operatingMode: "web",
                offersDelivery: false,
              }}
            />
          )}
        </ShopLayout>
      ),
    }),
    history: createMemoryHistory(),
  });

  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router as never} />
    </QueryClientProvider>,
  );
}

async function openTicket() {
  renderTicket();
  await screen.findByText("Ibu Sari");
}

function returnToTab() {
  act(() => {
    focusManager.setFocused(false);
    focusManager.setFocused(true);
  });
}

describe("returning to a tab", () => {
  it("keeps the ticket while the same person is signed in", async () => {
    await openTicket();
    returnToTab();
    await act(() => new Promise((resolve) => setTimeout(resolve, 50)));
    expect(screen.getByText("Ibu Sari")).toBeTruthy();
  });

  it.each([
    ["the session ended", refusal(401)],
    ["a colleague signed in", sessionOf("bob")],
    ["someone from another shop signed in", sessionOf("cora", "shop-b")],
    ["the session lost its shop access", refusal(403)],
  ])("removes customer details when %s", async (_, session) => {
    await openTicket();
    replies["/shop-session"] = session;
    returnToTab();

    await vi.waitFor(() =>
      expect(document.body.textContent).not.toContain("Ibu Sari"),
    );
  });

  // Two windows side by side both stay visible, so only the focus changes.
  it("removes customer details when the window gets the focus back", async () => {
    await openTicket();
    replies["/shop-session"] = sessionOf("bob");
    act(() => void window.dispatchEvent(new Event("focus")));

    await vi.waitFor(() =>
      expect(document.body.textContent).not.toContain("Ibu Sari"),
    );
  });

  it("removes customer details when a change is refused as someone else's", async () => {
    await openTicket();

    replies["/tickets/ticket-1/lines/bed/progress"] = {
      status: 409,
      data: { error: { code: "SESSION_CHANGED", message: "", details: {} } },
    };

    fireEvent.click(
      within(screen.getByRole("region", { name: "Services" })).getByRole(
        "button",
        { name: "Start Bed Cover" },
      ),
    );

    await vi.waitFor(() =>
      expect(document.body.textContent).not.toContain("Ibu Sari"),
    );
  });

  it("removes customer details when a payment is refused as someone else's", async () => {
    await openTicket();

    replies["/tickets/ticket-1/payment"] = {
      status: 409,
      data: { error: { code: "SESSION_CHANGED", message: "", details: {} } },
    };

    fireEvent.click(screen.getByRole("button", { name: "Record payment" }));
    fireEvent.click(screen.getByRole("radio", { name: "Cash" }));

    fireEvent.click(
      screen.getByRole("button", { name: "Yes, record payment" }),
    );

    await vi.waitFor(() =>
      expect(document.body.textContent).not.toContain("Ibu Sari"),
    );
  });

  it("removes customer details when a collection is refused as someone else's", async () => {
    const { data: unfinished } = TICKET.data;

    replies["/tickets/by-reference/W-0001"] = {
      status: 200,
      data: {
        data: {
          ...unfinished,
          status: "ready",
          readyAt: "2026-12-25T07:10:00.000Z",
          lines: unfinished.lines.map((line) => ({
            ...line,
            progress: "ready",
          })),
          payment: {
            actionId: "paid",
            amountIdr: 54_000,
            method: "cash",
            hasPhoto: false,
            missingPhotoReason: null,
            staffName: "Ada",
            recordedAt: "2026-12-25T07:12:00.000Z",
          },
        },
      },
    };

    replies["/tickets/ticket-1/collection"] = {
      status: 409,
      data: { error: { code: "SESSION_CHANGED", message: "", details: {} } },
    };

    await openTicket();
    fireEvent.click(screen.getByRole("button", { name: "Start collection" }));
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(screen.getByRole("button", { name: "Confirm collection" }));

    await vi.waitFor(() =>
      expect(document.body.textContent).not.toContain("Ibu Sari"),
    );
  });

  it("keeps the last confirmed ticket when the server can't be reached", async () => {
    await openTicket();
    replies["/tickets/by-reference/W-0001"] = "no reply";
    returnToTab();
    await screen.findByText(/Last confirmed/);
    expect(screen.getByText("Ibu Sari")).toBeTruthy();
  });

  it("removes a ticket that the server now refuses", async () => {
    await openTicket();
    replies["/tickets/by-reference/W-0001"] = refusal(404);
    returnToTab();
    await screen.findByText("No ticket has the reference W-0001");
    expect(document.body.textContent).not.toContain("Ibu Sari");
  });
});

it("021 A7: says what it waits for while the app opens", async () => {
  onlineManager.setOnline(false);
  renderTicket();

  await screen.findByText("Disconnected. Waiting for the network…");
  // Whoever has to go can still leave.
  expect(screen.getByRole("button", { name: "Sign out" })).toBeTruthy();

  act(() => onlineManager.setOnline(true));

  await screen.findByText("Ibu Sari");
  expect(screen.queryByText(/Waiting for the network/)).toBeNull();
});

describe("signing out", () => {
  function pressSignOut() {
    fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
  }

  it("leaves when the reply is lost but the session has ended", async () => {
    await openTicket();
    replies["/api/auth/sign-out"] = "no reply";
    replies["/shop-session"] = refusal(401);
    pressSignOut();
    await screen.findByText("Signed out.");
    expect(document.body.textContent).not.toContain("Ibu Sari");
  });

  it("warns when it can't tell whether the session has ended", async () => {
    await openTicket();
    replies["/api/auth/sign-out"] = "no reply";
    replies["/shop-session"] = "no reply";
    pressSignOut();
    await screen.findByText("You may still be signed in");
  });

  it("closes a phone's menu, which would cover that warning", async () => {
    await openTicket();
    replies["/api/auth/sign-out"] = "no reply";
    replies["/shop-session"] = "no reply";
    fireEvent.click(screen.getByRole("button", { name: "Menu" }));
    pressSignOut();
    await screen.findByText("You may still be signed in");
    const menuButton = screen.getByRole("button", { name: "Menu" });

    expect(menuButton.getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(menuButton);
  });
});

describe("the header", () => {
  const link = (name: string) =>
    screen.queryAllByRole("link", { name }).length > 0;

  it("014 A9: opens an owner's menu, and closes it with Escape", async () => {
    replies["/shop-session"] = sessionOf("ada", "shop-a", ["owner", "counter"]);
    await openTicket();

    const name = screen.getByRole("button", { name: "Bu Ratna" });
    const menu = document.getElementById("account-menu") as HTMLElement;

    expect(name.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(name);
    expect(name.getAttribute("aria-expanded")).toBe("true");
    within(menu).getByRole("link", { name: "Set up two-step sign-in" });
    within(menu).getByRole("link", { name: "WhatsApp messages" });

    const signOut = within(menu).getByRole("button", { name: "Sign out" });

    signOut.focus();
    fireEvent.keyDown(signOut, { key: "Escape" });
    expect(name.getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(name);

    fireEvent.click(name);
    fireEvent.pointerDown(document.body);
    expect(name.getAttribute("aria-expanded")).toBe("false");
  });

  it.each([
    [0, "Set up shop details"],
    [1, "Shop details"],
  ])(
    "019 A16: at version %i of the texts it says %s",
    async (version, name) => {
      replies["/shop-session"] = sessionOf("ada", "shop-a", [
        "owner",
        "counter",
      ]);

      replies["/shop-details"] = { status: 200, data: { data: { version } } };
      await openTicket();
      await settle();
      expect(link(name)).toBe(true);
    },
  );

  it("leads each person only to the pages they may use", async () => {
    await openTicket();
    expect(link("Tickets")).toBe(true);
    expect(link("New ticket")).toBe(true);
    expect(link("Prices")).toBe(false);
    expect(link("Staff")).toBe(false);
    expect(link("Computers")).toBe(false);
  });
});
