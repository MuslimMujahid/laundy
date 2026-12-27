import {
  focusManager,
  onlineManager,
  QueryClientProvider,
} from "@tanstack/react-query";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { AxiosError, type InternalAxiosRequestConfig } from "axios";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createQueryClient } from "@/lib/query-client";
import { api } from "@/lib/services/api/api";
import type {
  LineChange,
  LineProgress,
  Ticket,
  TicketLine,
} from "@/lib/services/api/tickets/tickets.api";
import { ticketCountsQueryOptions } from "@/lib/services/api/tickets/tickets.queries";
import {
  answerTo,
  serviceButton,
  stopClock,
  inRouter,
} from "@/lib/testing/ticket-page";
import { TicketView } from "./ticket-view";

function line(id: string, label: string, progress: LineProgress): TicketLine {
  return {
    id,
    serviceId: id,
    label,
    unit: "piece",
    quantity: 1,
    unitPriceIdr: 25_000,
    amountIdr: 25_000,
    progress,
    revision: { received: 1, in_progress: 2, ready: 3 }[progress],
    completedAt: progress === "ready" ? "2026-12-25T07:12:00.000Z" : null,
  };
}

/** A ticket whose bed cover has this progress and whose rug isn't started. */
function ticketWith(
  bedCover: LineProgress,
  changes: LineChange[] = [],
): Ticket {
  return {
    id: "ticket-1",
    reference: "W-0001",
    customerName: "Ibu Sari",
    customerPhone: null,
    intakeAt: "2026-12-25T07:00:00.000Z",
    promisedAt: "2099-12-28T07:00:00.000Z",
    timeZone: "Asia/Jakarta",
    totalIdr: 50_000,
    status: bedCover === "received" ? "received" : "in_progress",
    readyAt: null,
    lines: [
      line("bed", "Bed Cover", bedCover),
      line("rug", "Karpet", "received"),
    ],
    changes,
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
    recovery: null,
    checks: [],
    messages: [],
  };
}

function finishedBy(staffName: string, actionId: string): LineChange {
  return {
    actionId,
    lineId: "bed",
    kind: "finish",
    reason: null,
    staffName,
    changedAt: "2026-12-25T07:12:00.000Z",
  };
}

type SentChange = {
  url?: string;
  actionId: string;
  change: string;
  expectedRevision: number;
  reason?: string;
};

type Outcome = "saved" | "no reply" | { status: number; code: string };

/** Stands in for the network under the real Axios client. */
class FakeBackend {
  ticket = ticketWith("in_progress");
  /** False while the ticket can't be loaded. */
  isReachable = true;
  sent: SentChange[] = [];
  /** Answers the next load late, with the ticket as it was when asked. */
  slowLoad: Promise<void> | null = null;
  /** Holds every reply back until it resolves. */
  hold = Promise.resolve();
  /** Decides what happens to each change, and may change the ticket. */
  onChange: (change: SentChange) => Outcome = () => "saved";

  handle = async (config: InternalAxiosRequestConfig) => {
    const { method, url, data } = config;
    const ticketWhenAsked = this.ticket;
    let outcome: Outcome = this.isReachable ? "saved" : "no reply";

    if (method === "post") {
      const body = JSON.parse(data as string) as SentChange;

      this.sent.push({ ...body, url });
      outcome = this.onChange(body);
    }

    if (method === "get" && this.slowLoad) {
      const { slowLoad } = this;

      this.slowLoad = null;
      await slowLoad;

      return {
        statusText: "",
        headers: {},
        config,
        status: 200,
        data: { data: ticketWhenAsked },
      };
    }

    await this.hold;

    if (outcome === "no reply") {
      throw new AxiosError("Network Error", AxiosError.ERR_NETWORK, config);
    }

    const reply = { statusText: "", headers: {}, config };

    if (outcome !== "saved") {
      const { status, code } = outcome;
      const error = { code, message: code, details: {} };

      throw new AxiosError("Failed", undefined, config, undefined, {
        ...reply,
        status,
        data: { error },
      });
    }

    return { ...reply, status: 200, data: { data: this.ticket } };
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
});

async function openTicket(canChangeProgress = true, reference = "W-0001") {
  const queryClient = createQueryClient();

  queryClient.setDefaultOptions({ queries: { retry: false } });

  render(
    <QueryClientProvider client={queryClient}>
      {inRouter(
        <TicketView
          reference={reference}
          membershipId="ada"
          canChangeProgress={canChangeProgress}
          isCounterStaff={false}
          isOwnerAtShop={false}
          shop={{
            id: "shop-a",
            name: "Melati",
            operatingMode: "web",
            offersDelivery: false,
          }}
        />,
      )}
    </QueryClientProvider>,
  );

  await screen.findByRole("heading", { name: "Ticket W-0001" });

  return queryClient;
}

const SERVICE_CHANGE = /^(Start|Finish|Reopen) (Bed Cover|Karpet)$/;

const button = (name: string) =>
  SERVICE_CHANGE.test(name)
    ? serviceButton(name)
    : screen.getByRole("button", { name });

const press = (name: string) => fireEvent.click(button(name));

/** Waits until the last change shows beside its service. */
const findServiceButton = (name: string) =>
  vi.waitFor(() => serviceButton(name));

/** The form's own button, which repeats what it will do. */
const reopenButton = () =>
  within(screen.getByRole("region", { name: "What to do" })).getByRole(
    "button",
    { name: "Reopen Bed Cover" },
  );

const pressReopen = () => fireEvent.click(reopenButton());

/** Everything that can be pressed, apart from the history. */
const listButtons = () =>
  screen
    .getAllByRole("button")
    .map(({ ariaLabel, textContent }) => ariaLabel ?? textContent)
    .filter((name) => !name?.startsWith("History"));

/** What the page says about changes of the services. */
const progressStatus = () =>
  within(screen.getByRole("region", { name: "Services" })).getByRole("status")
    .textContent;

function returnToTab() {
  act(() => {
    focusManager.setFocused(false);
    focusManager.setFocused(true);
  });
}

/** Saves the finish in the fake backend, as a commit would. */
function commitFinish({ actionId }: SentChange) {
  backend.ticket = ticketWith("ready", [finishedBy("Budi", actionId)]);
}

describe("a ticket's services", () => {
  it("start as not started, with only Start on offer", async () => {
    backend.ticket = ticketWith("received");
    await openTicket();

    expect(button("History Nothing since intake")).toBeTruthy();
    expect(screen.getAllByText("Not started")).toHaveLength(2);
    expect(answerTo("Ready?")).toBe("Not yet. 2 of 2 left: Bed Cover, Karpet");

    // The next step repeats the first one.
    expect(listButtons()).toEqual([
      "Start Bed Cover",
      "Start Bed Cover",
      "Start Karpet",
      "Print nota",
      "Print bag paper",
    ]);
  });

  it("can be read but not changed without the processing role", async () => {
    backend.ticket = ticketWith("ready", [finishedBy("Budi", "a")]);
    await openTicket(false);

    expect(screen.getByText("Ready")).toBeTruthy();
    expect(screen.getByText("Finished Bed Cover")).toBeTruthy();
    expect(screen.getByText("Next: start the Karpet")).toBeTruthy();
    expect(listButtons()).toEqual(["Print nota", "Print bag paper"]);
  });

  it("show a change once it is confirmed, with who made it", async () => {
    backend.onChange = (change) => {
      commitFinish(change);

      return "saved";
    };

    await openTicket();
    press("Finish Bed Cover");

    await findServiceButton("Reopen Bed Cover");
    expect(screen.getByText("Budi, today 14:12")).toBeTruthy();

    expect(backend.sent).toMatchObject([
      {
        url: "/tickets/ticket-1/lines/bed/progress",
        membershipId: "ada",
        change: "finish",
        expectedRevision: 2,
      },
    ]);

    expect(progressStatus()).toBe("Saved: Finished Bed Cover.");
  });

  it("are up to date after a change on a lowercase address", async () => {
    backend.onChange = (change) => {
      commitFinish(change);

      return "saved";
    };

    await openTicket(true, "w-0001");
    press("Finish Bed Cover");

    await findServiceButton("Reopen Bed Cover");
  });
});

describe("pressing Start for too long", () => {
  /** Starts the bed cover, so that Finish replaces Start under the pointer. */
  async function start() {
    backend.ticket = ticketWith("received");

    backend.onChange = () => {
      backend.ticket = ticketWith("in_progress");

      return "saved";
    };

    await openTicket();
    fireEvent.click(button("Start Bed Cover"), { detail: 1 });
    await findServiceButton("Finish Bed Cover");
  }

  it("doesn't finish the service with the second half of a double-click", async () => {
    await start();
    fireEvent.click(button("Finish Bed Cover"), { detail: 2 });
    await act(() => new Promise((resolve) => setTimeout(resolve, 50)));

    expect(backend.sent.map(({ change }) => change)).toEqual(["start"]);
  });

  it("doesn't finish the service while Enter is held down", async () => {
    await start();

    // The browser presses the button again unless this event is cancelled.
    const isAllowed = fireEvent.keyDown(button("Finish Bed Cover"), {
      key: "Enter",
      repeat: true,
    });

    expect(isAllowed).toBe(false);
  });

  it("still finishes the service with a new click", async () => {
    await start();
    fireEvent.click(button("Finish Bed Cover"), { detail: 1 });

    await vi.waitFor(() =>
      expect(backend.sent.map(({ change }) => change)).toEqual([
        "start",
        "finish",
      ]),
    );
  });
});

describe("a refresh that started before a change", () => {
  it.each<Outcome>(["saved", "no reply"])(
    "can't bring back the old progress when the change is: %s",
    async (outcome) => {
      let answer = () => {};

      await openTicket();

      backend.slowLoad = new Promise((resolve) => {
        answer = resolve;
      });

      returnToTab();

      await vi.waitFor(() => expect(backend.slowLoad).toBeNull());

      backend.onChange = (change) => {
        commitFinish(change);

        return outcome;
      };

      press("Finish Bed Cover");
      setTimeout(answer, 30);
      await act(() => new Promise((resolve) => setTimeout(resolve, 80)));

      expect(button("Reopen Bed Cover")).toBeTruthy();
      expect(screen.queryByText("The change was not saved")).toBeNull();
    },
  );
});

describe("while disconnected", () => {
  it("never sends or queues a change", async () => {
    await openTicket();
    act(() => onlineManager.setOnline(false));

    expect(button("Finish Bed Cover").ariaDisabled).toBe("true");
    expect(progressStatus()).toMatch(/^Disconnected/);
    expect(screen.getByText(/Last confirmed/)).toBeTruthy();

    press("Finish Bed Cover");
    act(() => onlineManager.setOnline(true));
    await act(() => new Promise((resolve) => setTimeout(resolve, 50)));

    expect(backend.sent).toEqual([]);
  });
});

describe("a change without a reply", () => {
  it.each<[string, Outcome]>([
    ["the reply is lost", "no reply"],
    ["the server fails after saving", { status: 502, code: "UNKNOWN" }],
  ])("is found in the history when %s", async (_, outcome) => {
    backend.onChange = (change) => {
      commitFinish(change);

      return outcome;
    };

    await openTicket();
    press("Finish Bed Cover");

    await findServiceButton("Reopen Bed Cover");
    expect(screen.queryByText("Outcome unknown")).toBeNull();
    expect(backend.sent).toHaveLength(1);
  });

  it("can be tried again with the same action ID if it wasn't saved", async () => {
    backend.onChange = () => "no reply";
    await openTicket();
    press("Finish Bed Cover");
    await screen.findByText("The change was not saved");

    backend.onChange = (change) => {
      commitFinish(change);

      return "saved";
    };

    press("Finish Bed Cover");
    await findServiceButton("Reopen Bed Cover");

    const [first, second] = backend.sent;

    expect(second).toEqual(first);
    expect(backend.sent).toHaveLength(2);
  });

  it("keeps its action ID while another service is changed", async () => {
    backend.onChange = () => "no reply";
    await openTicket();
    press("Finish Bed Cover");
    await screen.findByText("The change was not saved");
    backend.onChange = () => "saved";
    press("Start Karpet");
    await screen.findByText("Saved: Started Karpet.");
    press("Finish Bed Cover");
    await vi.waitFor(() => expect(backend.sent).toHaveLength(3));

    expect(backend.sent[2]).toEqual(backend.sent[0]);
  });

  it("is no longer unknown once any refresh finds it", async () => {
    backend.onChange = (change) => {
      commitFinish(change);
      backend.isReachable = false;

      return "no reply";
    };

    await openTicket();
    press("Finish Bed Cover");
    await screen.findByRole("button", { name: "Check again" });
    backend.isReachable = true;
    returnToTab();

    await screen.findByText("Saved: Finished Bed Cover.");
    expect(screen.queryByText("Outcome unknown")).toBeNull();
    expect(button("Start Karpet").ariaDisabled).not.toBe("true");
  });

  it("still brings the lists beside the ticket up to date", async () => {
    const queryClient = await openTicket();
    const { queryKey } = ticketCountsQueryOptions("ada");

    const isOutdated = () => queryClient.getQueryState(queryKey)?.isInvalidated;

    queryClient.setQueryData(queryKey, {
      data: {
        unfinished: 1,
        overdue: 0,
        "awaiting-collection": 0,
        deliveries: 0,
        unchecked: 0,
      },
    });

    backend.onChange = ({ actionId }) => {
      backend.ticket = ticketWith("ready", [finishedBy("Ada", actionId)]);

      return "no reply";
    };

    expect(isOutdated()).toBe(false);
    press("Finish Bed Cover");
    await findServiceButton("Reopen Bed Cover");
    expect(isOutdated()).toBe(true);
  });

  it("is no longer called unsaved once it arrives late", async () => {
    let sent: SentChange | undefined;

    backend.onChange = (change) => {
      sent = change;

      return "no reply";
    };

    await openTicket();
    press("Finish Bed Cover");
    await screen.findByText("The change was not saved");
    commitFinish(sent!);
    returnToTab();

    await screen.findByText("Saved: Finished Bed Cover.");
    expect(screen.queryByText("The change was not saved")).toBeNull();
  });

  it("gets a new action ID for a different change", async () => {
    backend.onChange = () => "no reply";
    await openTicket();
    press("Finish Bed Cover");
    await screen.findByText("The change was not saved");
    press("Start Karpet");
    await vi.waitFor(() => expect(backend.sent).toHaveLength(2));

    expect(backend.sent[1]?.actionId).not.toBe(backend.sent[0]?.actionId);
  });

  it("stays unknown and blocks changes until the ticket can be loaded", async () => {
    backend.onChange = (change) => {
      commitFinish(change);
      backend.isReachable = false;

      return "no reply";
    };

    await openTicket();
    press("Finish Bed Cover");
    await screen.findByRole("button", { name: "Check again" });

    expect(screen.getByText("Outcome unknown")).toBeTruthy();
    expect(button("Start Karpet").ariaDisabled).toBe("true");

    // A check that fails keeps the focus, and one that succeeds passes it on.
    button("Check again").focus();
    press("Check again");
    expect(button("Checking…").hasAttribute("disabled")).toBe(false);
    await screen.findByRole("button", { name: "Check again" });
    expect(document.activeElement).toBe(button("Check again"));

    backend.isReachable = true;
    press("Check again");
    await findServiceButton("Reopen Bed Cover");
    expect(screen.queryByText("Outcome unknown")).toBeNull();
    expect(document.activeElement).toBe(button("Reopen Bed Cover"));
  });

  it("is checked again when the connection returns", async () => {
    backend.onChange = (change) => {
      commitFinish(change);
      backend.isReachable = false;

      return "no reply";
    };

    await openTicket();
    press("Finish Bed Cover");
    await screen.findByRole("button", { name: "Check again" });
    act(() => onlineManager.setOnline(false));
    backend.isReachable = true;
    act(() => onlineManager.setOnline(true));

    await findServiceButton("Reopen Bed Cover");
    expect(screen.queryByText("Outcome unknown")).toBeNull();
  });
});

describe("a refused change", () => {
  it("shows what a colleague did first", async () => {
    backend.onChange = () => {
      backend.ticket = ticketWith("ready", [finishedBy("Budi", "theirs")]);

      return { status: 409, code: "LINE_CHANGED" };
    };

    await openTicket();
    press("Finish Bed Cover");

    await screen.findByText("This service had already changed");
    expect(button("Reopen Bed Cover")).toBeTruthy();
    expect(screen.getByText("Finished Bed Cover")).toBeTruthy();
  });

  it("says why and leaves the service as it was", async () => {
    backend.onChange = () => ({ status: 403, code: "FORBIDDEN" });
    await openTicket();
    press("Finish Bed Cover");

    await screen.findByText("FORBIDDEN");
    expect(button("Finish Bed Cover").ariaDisabled).not.toBe("true");
  });
});

describe("reopening", () => {
  beforeEach(() => {
    backend.ticket = ticketWith("ready", [finishedBy("Budi", "a")]);
  });

  const reasonInput = () =>
    screen.getByLabelText<HTMLInputElement>("Why is Bed Cover being reopened?");

  it.each([
    ["", "Enter why this is being reopened"],
    ["   ", "Enter why this is being reopened"],
    ["x".repeat(201), "Use at most 200 characters"],
  ])("sends nothing for the reason %j", async (reason, message) => {
    await openTicket();
    press("Reopen Bed Cover");
    fireEvent.change(reasonInput(), { target: { value: reason } });
    pressReopen();

    const error = await screen.findByText(message);

    expect(reasonInput().getAttribute("aria-describedby")).toContain(error.id);
    expect(backend.sent).toEqual([]);
  });

  it("sends the reason, shows it, and moves focus to the next step", async () => {
    backend.onChange = ({ actionId, reason = null }) => {
      backend.ticket = ticketWith("in_progress", [
        { ...finishedBy("Budi", actionId), kind: "reopen", reason },
      ]);

      return "saved";
    };

    await openTicket();
    press("Reopen Bed Cover");
    expect(document.activeElement).toBe(reasonInput());
    fireEvent.change(reasonInput(), { target: { value: " Still damp " } });
    pressReopen();

    await screen.findByText("Reason: Still damp");

    expect(backend.sent).toMatchObject([
      { change: "reopen", expectedRevision: 3, reason: "Still damp" },
    ]);

    expect(document.activeElement).toBe(button("Finish Bed Cover"));
  });

  it("keeps the reason and a usable button when it wasn't saved", async () => {
    backend.onChange = () => "no reply";
    await openTicket();
    press("Reopen Bed Cover");
    fireEvent.change(reasonInput(), { target: { value: "Still damp" } });
    reopenButton().focus();

    let answer = () => {};

    backend.hold = new Promise((resolve) => {
      answer = resolve;
    });

    pressReopen();

    await vi.waitFor(() => expect(reopenButton().ariaDisabled).toBe("true"));

    // A natively disabled button would drop the keyboard focus.
    expect(reopenButton().hasAttribute("disabled")).toBe(false);
    answer();
    await screen.findByText("The change was not saved");

    expect(reasonInput().value).toBe("Still damp");
    expect(document.activeElement).toBe(reopenButton());
  });

  it("can be cancelled", async () => {
    await openTicket();
    press("Reopen Bed Cover");
    press("Cancel");

    expect(document.activeElement).toBe(button("Reopen Bed Cover"));
    expect(backend.sent).toEqual([]);
  });
});

describe("018 A10: the nota", () => {
  const findPrint = () => screen.queryByRole("button", { name: "Print nota" });

  it("is one press away", async () => {
    await openTicket();
    expect(findPrint()).not.toBeNull();
  });

  it("is there for staff who can't do anything else with it", async () => {
    await openTicket(false);
    expect(screen.queryByRole("button", { name: "Put on hold" })).toBeNull();
    expect(findPrint()).not.toBeNull();
  });

  it.each([
    [
      "cancelled",
      {
        cancellation: {
          actionId: "a",
          reason: "Changed their mind",
          refundMethod: null,
          staffName: "Rina",
          cancelledAt: "2026-12-25T07:12:00.000Z",
        },
      },
    ],
    [
      "unchecked",
      {
        recovery: {
          recordsUntil: "2026-12-25T07:12:00.000Z",
          startedAt: "2026-12-25T07:20:00.000Z",
        },
      },
    ],
  ])("isn't there for a ticket that is %s", async (_, change) => {
    backend.ticket = { ...ticketWith("in_progress"), ...change };
    await openTicket();
    expect(findPrint()).toBeNull();
  });
});
