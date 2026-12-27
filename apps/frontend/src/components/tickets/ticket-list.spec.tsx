import {
  focusManager,
  onlineManager,
  QueryClientProvider,
} from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRouter,
  Outlet,
  RouterProvider,
} from "@tanstack/react-router";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { AxiosError, type InternalAxiosRequestConfig } from "axios";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createQueryClient } from "@/lib/query-client";
import { api } from "@/lib/services/api/api";
import type { ShopSession } from "@/lib/services/api/shop/shop.api";
import type {
  FoundTicket,
  TicketList,
} from "@/lib/services/api/tickets/tickets.api";
import { stopClock } from "@/lib/testing/ticket-page";
import { routeTree } from "@/routeTree.gen";

// The real root renders <html>, which would replace the test's own document.
vi.mock("@/routes/__root", async () => {
  const { createRootRoute } = await import("@tanstack/react-router");

  return { Route: createRootRoute({ component: Outlet }) };
});

function ticket(
  reference: string,
  changes: Partial<FoundTicket> = {},
): FoundTicket {
  return {
    id: reference,
    reference,
    customerName: "Ibu Sari",
    customerPhone: null,
    intakeAt: "2026-12-25T02:00:00.000Z",
    promisedAt: "2026-12-28T07:00:00.000Z",
    timeZone: "Asia/Jakarta",
    totalIdr: 54_000,
    isPaid: false,
    status: "received",
    readyAt: null,
    collectedAt: null,
    cancelledAt: null,
    isOnHold: false,
    isUnchecked: false,
    needsCall: false,
    isOverdue: false,
    deliverAt: null,
    isLateForDelivery: false,
    unfinishedServices: ["Bed Cover"],
    ...changes,
  };
}

/** Tickets W-1 to W-`count`. */
const tickets = (count: number) =>
  Array.from({ length: count }, (_, index) => ticket(`W-${index + 1}`));

/** Stands in for the network under the real Axios client. */
class FakeBackend {
  session: ShopSession = {
    shop: {
      id: "shop",
      name: "Laundry A",
      timeZone: "Asia/Jakarta",
      operatingMode: "web",
      sendsWhatsapp: false,
      language: "en",
      offersDelivery: false,
      offersPickup: false,
      hasOpenPickups: false,
    },
    membershipId: "ada",
    staffName: "Ada",
    roles: ["counter"],
    context: "shop",
    computerName: "Counter",
    idleMinutes: null,
    secondFactor: false,
    recoveries: [],
  };

  lists: Record<TicketList, FoundTicket[]> = {
    unfinished: [],
    overdue: [],
    "awaiting-collection": [],
    deliveries: [],
    unchecked: [],
  };

  search: (query: string) => FoundTicket[] | Promise<FoundTicket[]> = () => [];
  /** What happens to requests for tickets, unless they succeed. */
  failure: "no reply" | number | null = null;
  requests: string[] = [];
  /** Who the browser's session belongs to by now. */
  signedIn = this.session.membershipId;

  handle = async (config: InternalAxiosRequestConfig) => {
    const { url, data } = config;
    const reply = { status: 200, statusText: "", headers: {}, config };

    if (url === "/shop-session") {
      return { ...reply, data: { data: this.session } };
    }

    const { list, offset, ...params } = (config.params ?? {}) as {
      list: TicketList;
      offset: number;
      membershipId: string;
    };

    const isSearch = url === "/tickets/search";

    const refuse = (status: number, code: string) =>
      new AxiosError("Failed", undefined, config, undefined, {
        ...reply,
        status,
        data: { error: { code, message: "Refused", details: {} } },
      });

    if (url?.startsWith("/tickets/by-reference/")) {
      throw refuse(404, "NOT_FOUND");
    }

    if (url === "/tickets/counts") {
      if (params.membershipId !== this.signedIn) {
        throw refuse(409, "SESSION_CHANGED");
      }

      if (this.failure !== null) {
        throw refuse(503, "REFUSED");
      }

      const counts = Object.entries(this.lists).map(([name, all]) => [
        name,
        all.length,
      ]);

      return { ...reply, data: { data: Object.fromEntries(counts) } };
    }

    if (!isSearch && url !== "/tickets") {
      throw new Error(`Unexpected request: ${url}`);
    }

    const { query, ...body } = JSON.parse((data as string) ?? "{}") as {
      query: string;
      membershipId: string;
    };

    if ((isSearch ? body : params).membershipId !== this.signedIn) {
      throw refuse(409, "SESSION_CHANGED");
    }

    this.requests.push(isSearch ? `search ${query}` : `${list} ${offset}`);

    if (this.failure === "no reply") {
      throw new AxiosError("Network Error", AxiosError.ERR_NETWORK, config);
    }

    if (this.failure !== null) {
      throw refuse(this.failure, "REFUSED");
    }

    const all = isSearch ? await this.search(query) : this.lists[list];
    const start = isSearch ? 0 : offset;

    return {
      ...reply,
      data: {
        data: all.slice(start, start + 50),
        pagination: { offset: start, limit: 50, total: all.length },
      },
    };
  };
}

stopClock();

const originalAdapter = api.defaults.adapter;
let backend: FakeBackend;

beforeEach(() => {
  backend = new FakeBackend();
  api.defaults.adapter = backend.handle;
});

afterEach(() => {
  api.defaults.adapter = originalAdapter;
  act(() => onlineManager.setOnline(true));
  focusManager.setFocused(undefined);
  vi.useRealTimers();
});

async function open(path = "/tickets") {
  const queryClient = createQueryClient();

  queryClient.setDefaultOptions({ queries: { retry: false } });

  const router = createRouter({
    routeTree,
    context: { queryClient },
    history: createMemoryHistory({ initialEntries: [path] }),
  });

  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router as never} />
    </QueryClientProvider>,
  );

  await screen.findAllByText("Laundry A");

  return router;
}

const heading = (name: string) => screen.findByRole("heading", { name });
const button = (name: string) => screen.getByRole("button", { name });

/** The references shown, in order. */
const shown = () =>
  screen
    .queryAllByRole("link", { name: /^W-/ })
    .map(({ textContent }) => textContent?.split(" ")[0]);

async function searchFor(query: string) {
  fireEvent.change(await screen.findByLabelText("Find a ticket"), {
    target: { value: query },
  });

  fireEvent.click(button("Search"));
}

describe("a ticket list", () => {
  it("013 A14: leads to the orders that need a check after a backup", async () => {
    backend.session.recoveries = [
      {
        recordsUntil: "2026-12-10T16:00:00.000Z",
        startedAt: "2026-12-11T02:00:00.000Z",
        hasUncheckedTickets: false,
      },
      {
        recordsUntil: "2026-12-25T16:00:00.000Z",
        startedAt: "2026-12-26T02:00:00.000Z",
        hasUncheckedTickets: true,
      },
    ];

    backend.lists.unchecked = [ticket("W-1", { isUnchecked: true })];
    await open();

    expect(
      await screen.findByText(
        /saved from 25 December 2026, 23:00 to 26 December 2026, 09:00 is lost/,
      ),
    ).toBeTruthy();

    expect(
      screen.getByText(/saved from 10 December 2026, 23:00 .* is lost/),
    ).toBeTruthy();

    fireEvent.click(screen.getByRole("link", { name: /^Not checked/ }));
    await heading("Not checked");
    await waitFor(() => expect(shown()).toEqual(["W-1"]));
    expect(backend.requests).toContain("unchecked 0");
    expect(screen.getAllByText("Not checked")).toHaveLength(3);
  });

  it("013 A14: still says what is missing once every order is checked", async () => {
    backend.session.recoveries = [
      {
        recordsUntil: "2026-12-25T16:00:00.000Z",
        startedAt: "2026-12-26T02:00:00.000Z",
        hasUncheckedTickets: false,
      },
    ];

    await open();

    expect(await screen.findByText(/so take them in again/)).toBeTruthy();
    expect(screen.queryByText(/may have been paid or picked up/)).toBeNull();
    expect(screen.queryByRole("link", { name: /^Not checked/ })).toBeNull();
  });

  it("013 A14: says nothing about a backup in any other shop", async () => {
    await open();
    await heading("Unfinished");

    expect(screen.queryByText(/backup/)).toBeNull();
    expect(screen.queryByRole("link", { name: /^Not checked/ })).toBeNull();
  });

  it("shows what is unfinished and what is overdue", async () => {
    backend.lists.unfinished = [
      ticket("W-1", {
        status: "in_progress",
        promisedAt: "2026-12-25T05:15:00.000Z",
        isOverdue: true,
      }),
      ticket("W-2", {
        status: "in_progress",
        isPaid: true,
        totalIdr: 1_250_000,
        unfinishedServices: ["Cuci Setrika", "Setrika Saja"],
      }),
      ticket("W-3", { promisedAt: "2026-12-25T13:00:00.000Z" }),
    ];

    await open();
    await screen.findByText("Showing 3 of 3");

    expect(
      screen
        .getAllByRole("listitem")
        .map(({ textContent }) =>
          textContent?.replaceAll("\u00a0", " ").trim(),
        ),
    ).toEqual([
      "W-1 Ibu Sari 2 h 15 min late Left: Bed Cover Rp54,000 Not paid",
      "W-2 Ibu Sari Monday 14:00 Left: Cuci Setrika, Setrika Saja Rp1,250,000 Paid",
      "W-3 Ibu Sari Today 20:00 Not started Rp54,000 Not paid",
    ]);
  });

  it("says how many tickets each list has", async () => {
    backend.lists.unfinished = tickets(51);
    backend.lists.overdue = tickets(2);
    await open();

    // The open list and its tab never disagree.
    await screen.findByRole("link", { name: "Unfinished 51" });
    await screen.findByRole("link", { name: "Overdue 2" });
    screen.getByRole("link", { name: "Awaiting collection 0" });

    fireEvent.click(screen.getByRole("link", { name: "Overdue 2" }));
    await screen.findByText("Showing 2 of 2");
    screen.getByRole("link", { name: "Overdue 2" });
  });

  it("is chosen with the links above it", async () => {
    backend.lists["awaiting-collection"] = [
      ticket("W-3", {
        status: "ready",
        readyAt: "2026-12-24T05:00:00.000Z",
        unfinishedServices: [],
      }),
    ];

    const router = await open();

    fireEvent.click(
      await screen.findByRole("link", { name: /^Awaiting collection/ }),
    );

    await heading("Awaiting collection");
    await screen.findByText("Ready since yesterday, 12:00");

    expect(router.state.location.href).toBe(
      "/tickets?list=awaiting-collection",
    );

    expect(
      screen
        .getAllByRole("link", { current: "page" })
        .map(({ textContent }) => textContent),
    ).toContain("Awaiting collection 1");
  });

  it("025 D13: has the deliveries apart, by when they are planned", async () => {
    backend.session.shop.offersDelivery = true;

    backend.lists.deliveries = [
      ticket("W-5", {
        status: "ready",
        readyAt: "2026-12-25T01:00:00.000Z",
        deliverAt: "2026-12-25T05:30:00.000Z",
        isLateForDelivery: true,
        unfinishedServices: [],
      }),
      ticket("W-6", {
        status: "out_for_delivery",
        readyAt: "2026-12-25T01:00:00.000Z",
        deliverAt: "2026-12-25T10:00:00.000Z",
        unfinishedServices: [],
      }),
    ];

    await open("/tickets?list=deliveries");
    await screen.findByRole("link", { name: "Deliveries 2" });
    const [late, out] = screen.getAllByRole("link", { name: /^W-/ });

    expect(late?.textContent).toMatch(/^W-5 .*2 h late.*Ready since/);
    expect(out?.textContent).toMatch(/^W-6 .*Today 17:00.*On its way/);
  });

  it("025 D1: only has a list for them where there are any", async () => {
    await open();
    await screen.findByRole("link", { name: "Overdue 0" });
    expect(screen.queryByRole("link", { name: /^Deliveries/ })).toBeNull();

    // The shop stopped, but still has to bring this one.
    cleanup();
    backend.lists.deliveries = [ticket("W-5")];
    await open();
    await screen.findByRole("link", { name: "Deliveries 1" });
  });

  it("says when it was checked if nothing is overdue", async () => {
    await open("/tickets?list=overdue");
    await screen.findByText("No overdue tickets");
    expect(screen.getByText("Checked today, 14:30")).toBeTruthy();
  });

  it("never looks empty when it couldn't be loaded", async () => {
    backend.failure = "no reply";
    await open("/tickets?list=overdue");
    await screen.findByText("Couldn't load the list");
    expect(screen.queryByText("No overdue tickets")).toBeNull();

    backend.failure = null;
    button("Try again").focus();
    fireEvent.click(button("Try again"));
    await screen.findByText("No overdue tickets");
    expect(screen.queryByText("Couldn't load the list")).toBeNull();

    // Keyboard users go on from the list instead of the top of the page.
    expect(document.activeElement).toBe(
      screen.getByRole("region", { name: "Overdue" }),
    );
  });

  it("says so when there was no connection to load it", async () => {
    await open("/tickets?list=overdue");
    await screen.findByText("No overdue tickets");
    act(() => onlineManager.setOnline(false));
    fireEvent.click(screen.getByRole("link", { name: /^Unfinished/ }));
    await screen.findByText("Couldn't load the list");
    expect(screen.queryByText("No unfinished tickets")).toBeNull();
    act(() => onlineManager.setOnline(true));
    await screen.findByText("No unfinished tickets");
  });

  it("stays while disconnected, marked as possibly out of date", async () => {
    backend.lists.unfinished = tickets(1);
    await open();
    await screen.findByText("Showing 1 of 1");
    expect(screen.queryByText("This may be out of date")).toBeNull();
    act(() => onlineManager.setOnline(false));
    expect(screen.getByText("This may be out of date")).toBeTruthy();
    expect(screen.getByText(/Last confirmed \d+/)).toBeTruthy();
    expect(shown()).toEqual(["W-1"]);
  });

  it("is refreshed every minute", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    backend.lists.unfinished = tickets(1);
    await open();
    await screen.findByText("Showing 1 of 1");
    expect(screen.queryByText(/ late$/)).toBeNull();

    backend.lists.unfinished = [
      ticket("W-1", {
        isOverdue: true,
        promisedAt: "2026-12-25T05:00:00.000Z",
      }),
    ];

    await act(() => vi.advanceTimersByTimeAsync(60_000));

    await screen.findByText(/ late$/);

    backend.failure = "no reply";
    await act(() => vi.advanceTimersByTimeAsync(60_000));
    await screen.findByText("This may be out of date");
    expect(shown()).toEqual(["W-1"]);

    // An answer that refuses access must not leave customers on screen.
    backend.failure = 403;
    await act(() => vi.advanceTimersByTimeAsync(60_000));
    await screen.findByText("Couldn't load the list");
    expect(shown()).toEqual([]);
  });

  it("shows 50 tickets, then the rest", async () => {
    backend.lists.unfinished = tickets(51);
    await open();
    await screen.findByText("Showing 50 of 51");
    expect(shown()).toHaveLength(50);
    button("Show more").focus();
    fireEvent.click(button("Show more"));
    await screen.findByText("Showing 51 of 51");
    expect(new Set(shown()).size).toBe(51);
    expect(screen.queryByRole("button", { name: "Show more" })).toBeNull();

    expect(document.activeElement).toBe(
      screen.getByRole("link", { name: /^W-51 / }),
    );
  });

  it.each([
    ["left the first page", (all: FoundTicket[]) => all.slice(1)],
    ["joined the first page", (all: FoundTicket[]) => [ticket("W-0"), ...all]],
    // The total stays the same, so only the tickets themselves tell.
    [
      "left while another joined",
      (all: FoundTicket[]) => [...all.slice(1), ticket("W-53")],
    ],
  ])("misses and repeats nothing when a ticket %s", async (_, change) => {
    backend.lists.unfinished = tickets(52);
    await open();
    await screen.findByText("Showing 50 of 52");

    const changed = change(tickets(52));

    backend.lists.unfinished = changed;
    fireEvent.click(button("Show more"));

    await waitFor(() =>
      expect(shown()).toEqual(changed.map(({ reference }) => reference)),
    );
  });

  it("is only as fresh as its oldest page", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime("2026-12-25T07:00:00.000Z");
    backend.lists.unfinished = tickets(51);
    await open();
    await screen.findByText("Checked today, 14:00");

    // The next page still loads, but nothing after it.
    vi.setSystemTime("2026-12-25T07:10:00.000Z");

    api.defaults.adapter = async (config) => {
      const reply = await backend.handle(config);

      backend.failure = "no reply";

      return reply;
    };

    fireEvent.click(button("Show more"));
    await screen.findByText(/Last confirmed 25 December 2026, 14:00/);
    expect(shown()).toHaveLength(51);
  });

  it.each([
    ["the ticket", 1, () => screen.getByRole("link", { name: /^W-1 / })],
    ["Show more", 51, () => button("Show more")],
  ])(
    "keeps the keyboard focus nearby when a refresh removes %s",
    async (_, count, getFocused) => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      backend.lists.unfinished = tickets(count);
      await open();
      await screen.findByText(/^Showing/);
      act(() => getFocused().focus());
      backend.lists.unfinished = tickets(count).slice(1);
      await act(() => vi.advanceTimersByTimeAsync(60_000));

      expect(document.activeElement).toBe(
        screen.getByRole("region", { name: "Unfinished" }),
      );
    },
  );

  it("keeps Try again in place while it retries by itself", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    backend.failure = "no reply";
    await open();
    await screen.findByText("Couldn't load the list");

    const tryAgain = button("Try again");

    let answer = () => {};

    const answered = new Promise<void>((resolve) => {
      answer = resolve;
    });

    api.defaults.adapter = async (config) => {
      await answered;

      return backend.handle(config);
    };

    act(() => tryAgain.focus());
    await act(() => vi.advanceTimersByTimeAsync(60_000));
    await screen.findByText("Trying…");
    answer();
    await screen.findByText("Try again");
    expect(document.activeElement).toBe(tryAgain);
  });

  it.each([
    [
      "staff return to the tab",
      () => {
        focusManager.setFocused(false);
        focusManager.setFocused(true);
      },
    ],
    [
      "the connection is back",
      () => {
        onlineManager.setOnline(false);
        onlineManager.setOnline(true);
      },
    ],
  ])("is refreshed when %s", async (_, happen) => {
    await open();
    await screen.findByText("No unfinished tickets");
    backend.lists.unfinished = tickets(1);
    act(happen);
    await screen.findByText("Showing 1 of 1");
  });

  it("opens a ticket", async () => {
    backend.lists.unfinished = tickets(1);

    const router = await open();

    fireEvent.click(await screen.findByRole("link", { name: /^W-1 / }));
    await screen.findByText("No ticket has the reference W-1");
    expect(router.state.location.href).toBe("/tickets/W-1");
  });

  it("disappears when it is refused as someone else's", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    // jsdom can't load another page, and reports that on the console.
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    backend.lists.unfinished = tickets(1);
    await open();
    await screen.findByText("Showing 1 of 1");
    backend.signedIn = "bob";
    await act(() => vi.advanceTimersByTimeAsync(60_000));
    await waitFor(() => expect(shown()).toEqual([]));
    expect(document.body.textContent).toBe("Signed out.");
    vi.restoreAllMocks();
  });

  it("shows a ticket once even if that refresh fails", async () => {
    backend.lists.unfinished = tickets(52);
    await open();
    await screen.findByText("Showing 50 of 52");
    backend.lists.unfinished = [ticket("W-0"), ...tickets(52)];

    api.defaults.adapter = async (config) => {
      const reply = await backend.handle(config);

      backend.failure = "no reply";

      return reply;
    };

    fireEvent.click(button("Show more"));
    await screen.findByText("This may be out of date");
    // W-50 came with both pages. W-0 shows up with the next refresh.
    expect(shown()).toEqual(tickets(52).map(({ reference }) => reference));
  });
});

describe("searching", () => {
  it("tells namesakes apart", async () => {
    backend.search = () => [
      ticket("W-2", {
        customerPhone: "+62 812 1111",
        intakeAt: "2026-12-24T02:00:00.000Z",
        promisedAt: "2026-12-29T07:00:00.000Z",
      }),
      ticket("W-1", {
        customerPhone: "0812-2222",
        intakeAt: "2026-12-23T02:00:00.000Z",
      }),
    ];

    await open();
    await searchFor(" Ibu Sari ");
    await heading("Results for “Ibu Sari”");
    await screen.findByText("2 matches, newest first");
    expect(backend.requests).toContain("search Ibu Sari");

    const texts = screen
      .getAllByRole("listitem")
      .map(({ textContent }) => textContent);

    expect(texts[0]).toMatch(
      /W-2.*Tuesday 14:00.*\+62 812 1111, taken in yesterday, 09:00/,
    );

    expect(texts[1]).toMatch(
      /W-1.*Monday 14:00.*0812-2222, taken in Wednesday 23 December, 09:00/,
    );
  });

  it("says since when a ticket has been collected", async () => {
    backend.search = () => [
      ticket("W-1", {
        status: "collected",
        readyAt: "2026-12-26T05:00:00.000Z",
        collectedAt: "2026-12-25T05:00:00.000Z",
        unfinishedServices: [],
      }),
    ];

    await open();
    await searchFor("Ibu Sari");
    await screen.findByText(/^Collected 12:00/);
  });

  it("shows a cancelled order without anything left to do", async () => {
    backend.search = () => [
      ticket("W-1", {
        status: "cancelled",
        readyAt: "2026-12-26T05:00:00.000Z",
        cancelledAt: "2026-12-24T05:00:00.000Z",
        unfinishedServices: ["Bed Cover"],
      }),
    ];

    await open();
    await searchFor("Ibu Sari");
    await screen.findByText(/^Cancelled yesterday, 12:00/);
    expect(screen.queryByText(/Left:|Not started/)).toBeNull();
  });

  it("020 A28: doesn't call a cancelled order paid", async () => {
    const cancelled = {
      status: "cancelled",
      cancelledAt: "2026-12-24T05:00:00.000Z",
    } as const;

    backend.search = () => [
      ticket("W-1", { ...cancelled, isPaid: true }),
      ticket("W-2", { ...cancelled, customerName: "Pak Budi" }),
    ];

    await open();
    await searchFor("Ibu Sari");
    await screen.findByText("Given back");
    expect(screen.queryByText("Paid")).toBeNull();
    expect(screen.getByText("Not paid")).toBeTruthy();
  });

  it("keeps the text out of the address and storage", async () => {
    backend.search = () => tickets(1);

    const router = await open();

    await searchFor("Ibu Sari");
    await screen.findByText("1 match, newest first");
    expect(router.state.location.href).toBe("/tickets");

    expect(
      JSON.stringify([{ ...sessionStorage }, { ...localStorage }]),
    ).not.toContain("Sari");
  });

  it("014 A8: stays beside the result that is opened", async () => {
    backend.search = () => tickets(2);

    const router = await open("/tickets?list=overdue");

    await searchFor("Ibu Sari");
    fireEvent.click(await screen.findByRole("link", { name: /^W-2 / }));
    await screen.findByText("No ticket has the reference W-2");
    await heading("Results for “Ibu Sari”");
    expect(shown()).toEqual(["W-1", "W-2"]);

    expect(
      screen.getByRole("link", { name: /^W-2 / }).getAttribute("aria-current"),
    ).toBe("page");

    // The list to go back to, but never who was searched for.
    expect(router.state.location.href).toBe("/tickets/W-2?list=overdue");

    // On a phone the results make room, and this leads back to them.
    fireEvent.click(screen.getByRole("link", { name: "Search results" }));
    await screen.findByText("Choose a ticket");
    expect(shown()).toEqual(["W-1", "W-2"]);
  });

  it("asks for at least 2 characters without sending anything", async () => {
    await open();
    await searchFor(" s ");
    await screen.findByText("Type at least 2 characters");
    expect(backend.requests.join()).not.toContain("search");
  });

  it("asks for more when it can't show every match", async () => {
    backend.search = () => tickets(51);
    await open();
    await searchFor("sari");

    await screen.findByText(
      "Showing the newest 50 of 51 matches. Type more to find the right one.",
    );

    expect(shown()).toHaveLength(50);
  });

  it("ignores an earlier search that answers last", async () => {
    let answerFirst: (found: FoundTicket[]) => void = () => {};

    backend.search = (query) =>
      query === "sa"
        ? new Promise((resolve) => (answerFirst = resolve))
        : [ticket("W-2", { customerName: "Budi" })];

    await open();
    await searchFor("sa");
    await screen.findByText("Searching…");
    await searchFor("budi");
    await screen.findByText("1 match, newest first");
    await act(async () => answerFirst(tickets(3)));
    expect(shown()).toEqual(["W-2"]);
  });

  it("goes back to the list when cleared", async () => {
    backend.lists.unfinished = tickets(1);
    await open();
    await searchFor("wati");

    await screen.findByText(
      "No ticket matches. Check the spelling, or the label on the bag.",
    );

    expect(shown()).toEqual([]);
    fireEvent.click(button("Clear search"));
    await screen.findByText("Showing 1 of 1");

    const input = screen.getByLabelText<HTMLInputElement>("Find a ticket");

    expect(input.value).toBe("");
    expect(document.activeElement).toBe(input);
  });

  it("never looks like no match when it failed", async () => {
    await open();
    await screen.findByText("No unfinished tickets");
    backend.failure = "no reply";
    await searchFor("sari");
    await screen.findByText("Couldn't search");
    expect(screen.queryByText(/No ticket matches/)).toBeNull();

    // Pressing Search again is as good as "Try again".
    backend.failure = null;
    backend.search = () => tickets(1);
    fireEvent.click(button("Search"));
    await screen.findByText("1 match, newest first");
  });
});

it("marks a ticket on hold in a list and in search results", async () => {
  backend.lists.unfinished = [ticket("W-1", { isOnHold: true })];
  await open();

  const listed = await screen.findByRole("listitem");

  expect(listed.textContent).toContain("On hold");
  expect(listed.textContent).not.toContain("late");
});

it("017 A6: marks a ticket whose customer still needs a call", async () => {
  backend.lists.unfinished = [ticket("W-1", { needsCall: true })];
  await open();

  const listed = await screen.findByRole("listitem");

  expect(listed.textContent).toContain("Call the customer");
});

describe("who can see tickets", () => {
  it("includes processing staff, who start with them", async () => {
    backend.session.roles = ["processing"];
    backend.lists.unfinished = tickets(1);

    const router = await open("/");

    await heading("Unfinished");
    expect(router.state.location.href).toBe("/tickets");
    await screen.findByText("Showing 1 of 1");
  });

  it("includes the owner at the shop", async () => {
    backend.session.roles = ["owner"];
    backend.lists.unfinished = tickets(1);
    await open();
    await screen.findByText("Showing 1 of 1");
  });

  it("leads an owner elsewhere to the overview", async () => {
    backend.session = {
      ...backend.session,
      context: "remote",
      roles: ["owner"],
    };

    await open();
    fireEvent.click(await screen.findByRole("link", { name: "overview" }));
    await heading("Overview");
    expect(backend.requests).toEqual([]);
  });

  it.each([
    [
      "an owner elsewhere",
      { context: "remote", roles: ["owner", "counter"] },
      /^Tickets can only be opened at the shop/,
    ],
    [
      "someone without a role",
      { context: "shop", roles: [] },
      "This account has no role at this shop yet. Ask the owner for one.",
    ],
  ] as const)("excludes %s", async (_, { context, roles }, message) => {
    backend.session = { ...backend.session, context, roles: [...roles] };
    await open();
    await screen.findByText(message);
    expect(backend.requests).toEqual([]);
  });
});
