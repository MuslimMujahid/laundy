import { onlineManager } from "@tanstack/react-query";
import { act, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type {
  Overview as OverviewData,
  OverviewTicket,
} from "@/lib/services/api/overview/overview.api";
import type { OperatingMode } from "@/lib/services/api/shop/shop.api";
import {
  createFakeApi,
  ok,
  refused,
  shopSession,
} from "@/lib/testing/fake-api";
import { button, press, renderPage } from "@/lib/testing/render-page";
import { settle } from "@/lib/testing/settle";
import { Overview } from "./overview";

const OVERVIEW = "GET /overview";
const MINUTE_MS = 60_000;
const STALE = "This may be out of date";
/** 13:50 at the shop. */
const START = Date.parse("2026-12-28T06:50:00.000Z");

const api = createFakeApi();

beforeEach(() => {
  // Requests to the fake backend need no timers, but `settle` does.
  vi.useFakeTimers({
    now: START,
    shouldAdvanceTime: true,
    advanceTimeDelta: 1,
  });
});

afterEach(() => {
  act(() => onlineManager.setOnline(true));
  vi.useRealTimers();
});

const at = (time: string) => `2026-12-28T${time}:00.000+07:00`;

const ticket = (
  reference: string,
  changes: Partial<OverviewTicket> = {},
): OverviewTicket => ({
  reference,
  promisedAt: at("18:00"),
  timeZone: "Asia/Jakarta",
  readyAt: null,
  deliverAt: null,
  status: "received",
  isOnHold: false,
  isUnchecked: false,
  isLateForDelivery: false,
  unfinishedServices: ["Bed Cover"],
  ...changes,
});

const list = (...tickets: OverviewTicket[]) => ({
  total: tickets.length,
  tickets,
});

const overview = (changes: Partial<OverviewData> = {}): OverviewData => ({
  takenAt: new Date(START).toISOString(),
  overdue: list(),
  notDue: list(),
  awaitingCollection: list(),
  deliveries: list(),
  ...changes,
});

const openPage = (operatingMode: OperatingMode = "web") => {
  const session = shopSession({ context: "remote", idleMinutes: null });

  return renderPage(() => (
    <Overview
      session={{ ...session, shop: { ...session.shop, operatingMode } }}
    />
  ));
};

async function pass(minutes: number) {
  await act(() => vi.advanceTimersByTimeAsync(minutes * MINUTE_MS));
  await settle();
}

/** Holds the next answers back until the returned function is called. */
function answerLater(reply: () => ReturnType<typeof ok>): () => void {
  let answer: () => void = () => undefined;

  const isAnswered = new Promise<void>((resolve) => {
    answer = resolve;
  });

  api.on[OVERVIEW] = async () => {
    await isAnswered;

    return reply();
  };

  return answer;
}

const part = (name: string) => within(screen.getByRole("region", { name }));

/** The references in a part of the page. */
const shownIn = (name: string) =>
  screen.queryByRole("region", { name }) &&
  part(name)
    .queryAllByText(/^T-\d+$/)
    .map(({ textContent }) => textContent);

const isStale = () => screen.queryByText(STALE) !== null;

describe("the overview of an owner elsewhere", () => {
  it("013 A14: says which records are missing, and what isn't checked", async () => {
    api.on[OVERVIEW] = ok(
      overview({
        notDue: list(ticket("T-1", { isUnchecked: true }), ticket("T-2")),
      }),
    );

    await renderPage(() => (
      <Overview
        session={shopSession({
          context: "remote",
          recoveries: [
            {
              recordsUntil: at("08:00"),
              startedAt: at("09:30"),
              hasUncheckedTickets: true,
            },
          ],
        })}
      />
    ));

    expect(
      screen.getByText(
        /saved from 28 December 2026, 08:00 to 28 December 2026, 09:30 is lost/,
      ),
    ).toBeTruthy();

    expect(
      part("Not due yet")
        .getAllByRole("listitem")
        .map((item) => within(item).queryByText("Not checked") !== null),
    ).toEqual([true, false]);
  });

  it("A1: shows the three lists, and what is on hold", async () => {
    api.on[OVERVIEW] = (query) => {
      expect(query).toEqual({ membershipId: "ratna" });

      return ok(
        overview({
          overdue: list(
            ticket("T-1", {
              promisedAt: at("09:00"),
              status: "in_progress",
              unfinishedServices: ["Cuci Setrika", "Setrika Saja"],
            }),
            ticket("T-2", { promisedAt: at("10:00"), isOnHold: true }),
          ),
          notDue: list(ticket("T-3")),
          awaitingCollection: list(
            ticket("T-4", {
              readyAt: at("08:30"),
              status: "ready",
              unfinishedServices: [],
            }),
          ),
        }),
      );
    };

    await openPage();

    expect(shownIn("Overdue")).toEqual(["T-1", "T-2"]);
    expect(shownIn("Not due yet")).toEqual(["T-3"]);
    expect(shownIn("Awaiting collection")).toEqual(["T-4"]);
    expect(shownIn("Not verified")).toBeNull();
    screen.getByText("Checked 28 December 2026, 13:50");
    expect(isStale()).toBe(false);

    const [late, held] = part("Overdue")
      .getAllByRole("listitem")
      .map((item) => item.textContent);

    expect(late).toContain("4 h 50 min late");
    expect(late).toContain("Cuci Setrika, Setrika Saja");
    expect(late).not.toContain("On hold");
    expect(held).toContain("On hold");

    part("Awaiting collection").getByText("Since today, 08:30");
    part("Not due yet").getByText("Due today, 18:00");

    // Tickets can only be opened at the shop.
    expect(screen.queryByRole("link")).toBeNull();
  });

  it("025 D13: has deliveries apart from what customers collect", async () => {
    api.on[OVERVIEW] = ok(
      overview({
        deliveries: list(
          ticket("T-5", {
            status: "ready",
            readyAt: at("08:00"),
            deliverAt: at("10:00"),
            isLateForDelivery: true,
            unfinishedServices: [],
          }),
          ticket("T-6", {
            status: "out_for_delivery",
            readyAt: at("08:00"),
            deliverAt: at("17:00"),
            unfinishedServices: [],
          }),
        ),
      }),
    );

    await openPage();

    expect(shownIn("Awaiting collection")).toEqual([]);
    expect(shownIn("Deliveries")).toEqual(["T-5", "T-6"]);

    const [late, out] = part("Deliveries")
      .getAllByRole("listitem")
      .map(({ textContent }) => textContent);

    expect(late).toContain("3 h 50 min late");
    expect(out).toContain("On its way");
    expect(out).toContain("Planned for today, 17:00");
  });

  it("025 D1: has no deliveries in a shop without any", async () => {
    api.on[OVERVIEW] = ok(overview());
    await openPage();
    expect(shownIn("Deliveries")).toBeNull();
  });

  it.each([409, 403])(
    "A5: shows nothing any more after a %i",
    async (status) => {
      api.on[OVERVIEW] = ok(overview({ overdue: list(ticket("T-1")) }));
      await openPage();
      expect(shownIn("Overdue")).toEqual(["T-1"]);

      api.on[OVERVIEW] = refused(status, "SESSION_CHANGED");
      await pass(1);
      expect(document.body.textContent).not.toContain("T-1");
      screen.getByText("Refused: SESSION_CHANGED");
      expect(screen.queryByText("No data yet")).toBeNull();

      // Failing for another reason doesn't bring the lists back.
      api.on[OVERVIEW] = "no reply";
      await pass(1);
      expect(document.body.textContent).not.toContain("T-1");

      api.on[OVERVIEW] = ok(overview({ overdue: list(ticket("T-2")) }));
      await press("Try again");
      expect(shownIn("Overdue")).toEqual(["T-2"]);
    },
  );

  it.each([408, 429, 500])("keeps the lists after a %i", async (status) => {
    api.on[OVERVIEW] = ok(overview({ overdue: list(ticket("T-1")) }));
    await openPage();
    api.on[OVERVIEW] = refused(status);
    await pass(1.1);
    expect(isStale()).toBe(true);
    expect(shownIn("Overdue")).toEqual(["T-1"]);
  });

  it.each([
    ["web", false],
    ["hybrid", true],
    ["mobile", true],
  ] as const)(
    "A8: in a %s shop, warns about phones: %s",
    async (mode, warns) => {
      api.on[OVERVIEW] = ok(overview());
      await openPage(mode);
      screen.getByText("No overdue tickets");
      expect(/phone/i.test(document.body.textContent ?? "")).toBe(warns);
    },
  );

  it("A9: never calls an order late that nobody has checked", async () => {
    api.on[OVERVIEW] = ok(
      overview({
        notDue: list(
          ticket("T-1", { promisedAt: at("14:00") }),
          ticket("T-2", { promisedAt: at("15:00") }),
        ),
      }),
    );

    await openPage();
    api.on[OVERVIEW] = "no reply";
    await pass(1.1);
    expect(isStale()).toBe(true);
    screen.getByText(/Last confirmed 28 December 2026, 13:50/);
    expect(shownIn("Not verified")).toBeNull();

    await pass(24);
    expect(shownIn("Overdue")).toEqual([]);
    expect(shownIn("Not verified")).toEqual(["T-1"]);
    expect(shownIn("Not due yet")).toEqual(["T-2"]);
    part("Not due yet").getByText("Not due yet: 1");
    part("Overdue").getByText("No overdue tickets at the last check");
    screen.getByText(/Last confirmed 28 December 2026, 13:50/);

    api.on[OVERVIEW] = ok(
      overview({
        takenAt: new Date().toISOString(),
        notDue: list(ticket("T-2", { promisedAt: at("15:00") })),
        awaitingCollection: list(
          ticket("T-1", { readyAt: at("13:58"), status: "ready" }),
        ),
      }),
    );

    await pass(1);
    expect(isStale()).toBe(false);
    expect(shownIn("Not verified")).toBeNull();
    expect(shownIn("Awaiting collection")).toEqual(["T-1"]);
    part("Overdue").getByText("No overdue tickets");
  });

  it("A9: is out of date before the first retry", async () => {
    api.on[OVERVIEW] = ok(overview());
    const queryClient = await openPage();

    queryClient.setDefaultOptions({ queries: { retry: 3, retryDelay: 9000 } });
    await pass(0.5);

    api.on[OVERVIEW] = "no reply";
    await pass(0.52);
    expect(queryClient.isFetching()).toBe(1);
    expect(isStale()).toBe(true);
    screen.getByText(/Can't reach the server/);
  });

  it("is out of date from going offline until the next answer", async () => {
    api.on[OVERVIEW] = ok(overview());
    await openPage();
    act(() => onlineManager.setOnline(false));
    expect(isStale()).toBe(true);

    const answer = answerLater(() => ok(overview()));

    // The refresh that was held back starts now.
    await pass(1.1);
    act(() => onlineManager.setOnline(true));
    await settle();
    expect(api.count(OVERVIEW)).toBe(2);
    expect(isStale()).toBe(true);

    answer();
    await settle();
    expect(isStale()).toBe(false);
  });

  it("A10: doesn't take a failed load for good news", async () => {
    api.on[OVERVIEW] = "no reply";
    await openPage();
    screen.getByText("No data yet");
    expect(screen.queryByText(/overdue/i)).toBeNull();

    api.on[OVERVIEW] = ok(overview());
    await press("Try again");
    screen.getByText("No overdue tickets");
    expect(screen.queryByText("No data yet")).toBeNull();
    expect(document.activeElement).not.toBe(document.body);
  });

  it("A11: is out of date after sleep, until the answer arrives", async () => {
    api.on[OVERVIEW] = ok(
      overview({ notDue: list(ticket("T-1", { promisedAt: at("14:00") })) }),
    );

    await openPage();

    const answer = answerLater(() =>
      ok(overview({ takenAt: new Date().toISOString() })),
    );

    vi.setSystemTime(START + 60 * MINUTE_MS);
    act(() => void window.dispatchEvent(new Event("visibilitychange")));
    act(() => void document.dispatchEvent(new Event("visibilitychange")));
    await settle();
    expect(isStale()).toBe(true);
    // Nothing has failed.
    expect(screen.queryByText(/Can't reach the server/)).toBeNull();
    expect(shownIn("Not verified")).toEqual(["T-1"]);

    answer();
    await settle();
    expect(isStale()).toBe(false);
    screen.getByText("Checked 28 December 2026, 14:50");
  });

  it("A12: doesn't trust the device's clock", async () => {
    // An hour ahead of the server.
    vi.setSystemTime(START + 60 * MINUTE_MS);

    api.on[OVERVIEW] = ok(
      overview({ notDue: list(ticket("T-1", { promisedAt: at("14:00") })) }),
    );

    await openPage();
    expect(shownIn("Not due yet")).toEqual(["T-1"]);
    expect(isStale()).toBe(false);

    // Set right by its owner, before the next refresh.
    vi.setSystemTime(START);
    await pass(0.2);
    expect(isStale()).toBe(true);
    expect(shownIn("Not due yet")).toEqual([]);
    expect(shownIn("Not verified")).toEqual(["T-1"]);
    // Without a clock to go by, "today" could be wrong.
    part("Not verified").getByText("Due 28 December 2026, 14:00");

    await press("Refresh now");
    expect(isStale()).toBe(false);
    expect(shownIn("Not due yet")).toEqual(["T-1"]);
  });

  it("trusts a new answer before the page has looked at the clock", async () => {
    api.on[OVERVIEW] = ok(overview());
    await openPage();

    api.on[OVERVIEW] = () =>
      ok(
        overview({
          takenAt: new Date().toISOString(),
          notDue: list(ticket("T-1")),
        }),
      );

    vi.setSystemTime(START + 60 * MINUTE_MS);
    await press("Refresh now");
    expect(isStale()).toBe(false);
    expect(shownIn("Not due yet")).toEqual(["T-1"]);
  });

  it("doesn't rule out that an order became late since", async () => {
    api.on[OVERVIEW] = ok(
      overview({
        notDue: list(
          ticket("T-1", { promisedAt: "2026-12-28T13:50:20.000+07:00" }),
        ),
      }),
    );

    await openPage();
    part("Overdue").getByText("No overdue tickets");
    await pass(0.5);
    expect(isStale()).toBe(false);
    expect(shownIn("Not verified")).toEqual(["T-1"]);
    part("Overdue").getByText("No overdue tickets at the last check");
  });

  it("knows nothing about tickets that weren't sent", async () => {
    const tickets = Array.from({ length: 200 }, (_, index) =>
      ticket(`T-${index}`, { promisedAt: at("14:00") }),
    );

    api.on[OVERVIEW] = ok(overview({ notDue: { total: 250, tickets } }));
    await openPage();
    part("Not due yet").getByText("Showing 200 of 250");
    api.on[OVERVIEW] = "no reply";
    await pass(11);
    part("Not verified").getByText("Showing 200 of 250");
    part("Not due yet").getByText("Nothing else is unfinished");
  });

  it("A13: says how many of the late tickets are shown", async () => {
    const late = Array.from({ length: 200 }, (_, index) =>
      ticket(`T-${index}`, { promisedAt: at("09:00") }),
    );

    api.on[OVERVIEW] = ok(overview({ overdue: { total: 201, tickets: late } }));
    await openPage();
    expect(shownIn("Overdue")).toHaveLength(200);
    screen.getByText("Showing 200 of 201");
  });

  it("A14: keeps the keyboard focus through every refresh", async () => {
    api.on[OVERVIEW] = ok(overview({ overdue: list(ticket("T-1")) }));
    await openPage();
    await press("Refresh now");
    expect(api.count(OVERVIEW)).toBe(2);
    expect(document.activeElement).toBe(button("Refresh now"));

    // One that comes by itself leaves the button as it is.
    const answer = answerLater(() => ok(overview()));

    await pass(1.1);
    expect(api.count(OVERVIEW)).toBe(3);
    expect(document.activeElement).toBe(button("Refresh now"));
    answer();
    await settle();
    expect(document.activeElement).toBe(button("Refresh now"));

    api.on[OVERVIEW] = refused(409, "SESSION_CHANGED");
    await press("Refresh now");
    expect(document.activeElement).not.toBe(document.body);
  });
});
