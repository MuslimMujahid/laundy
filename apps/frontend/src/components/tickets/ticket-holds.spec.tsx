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
  within,
} from "@testing-library/react";
import { AxiosError, type InternalAxiosRequestConfig } from "axios";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createQueryClient } from "@/lib/query-client";
import { api } from "@/lib/services/api/api";
import type { OperatingMode } from "@/lib/services/api/shop/shop.api";
import type {
  Hold,
  HoldResolution,
  Ticket,
} from "@/lib/services/api/tickets/tickets.api";
import { settle } from "@/lib/testing/settle";
import { answerTo, stopClock, inRouter } from "@/lib/testing/ticket-page";
import { TicketView } from "./ticket-view";

const ON_HOLD = "Don't hand over the laundry";
const UNKNOWN = "Outcome unknown. Don't hand over the laundry yet";
const START = "Start collection";
const OTHER_ID = "0b2f3c1e-6a0b-4d5e-8f70-1a2b3c4d5e6f";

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
  payment: {
    actionId: "paid",
    amountIdr: 54_000,
    method: "cash",
    hasPhoto: false,
    missingPhotoReason: null,
    staffName: "Budi",
    recordedAt: "2026-12-25T07:12:00.000Z",
  },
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

const LOST: Hold = {
  actionId: "lost",
  kind: "lost_ticket",
  reason: "Washed with the trousers",
  staffName: "Budi",
  openedAt: "2026-12-25T07:20:00.000Z",
  resolution: null,
};

const DISPUTE: Hold = {
  ...LOST,
  actionId: "dispute",
  kind: "dispute",
  reason: "A button is missing",
};

const PROVEN: HoldResolution = {
  actionId: "settled",
  note: "Showed a photo with W-0001",
  proof: "ticket_copy",
  staffName: "Ibu Rina",
  resolvedAt: "2026-12-25T07:30:00.000Z",
};

const withHolds = (...holds: Hold[]): Ticket => ({ ...READY, holds });

type Sent = { url: string; actionId: string } & Partial<
  Record<"kind" | "reason" | "note" | "proof", string>
>;

/** Stands in for the network under the real Axios client. */
class FakeBackend {
  ticket = READY;
  sent: Sent[] = [];
  /** Whether requests reach the backend, and whether replies come back. */
  arrives = true;
  losesReplies = false;
  canLoad = true;
  /** Answers that no action has the ID that was looked up. */
  missesActions = false;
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

    if (url.startsWith("/actions/") && this.missesActions) {
      throw refuse(404, "NOT_FOUND");
    }

    if (method === "post") {
      const request = { ...(JSON.parse(data as string) as Sent), url };

      this.sent.push(request);

      if (this.refusal) {
        throw refuse(409, this.refusal);
      }

      if (this.arrives) {
        this.ticket = apply(this.ticket, request);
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

function apply(ticket: Ticket, request: Sent): Ticket {
  const { url, actionId, note = "", proof = null } = request;

  if (url.endsWith("/holds")) {
    const { kind, reason = "" } = request as Partial<Hold>;

    return {
      ...ticket,
      holds: [
        { ...LOST, actionId, kind: kind ?? "dispute", reason },
        ...ticket.holds,
      ],
    };
  }

  const resolution = { ...PROVEN, actionId, note, proof } as HoldResolution;

  return {
    ...ticket,
    holds: ticket.holds.map((hold) =>
      url.includes(`/holds/${hold.actionId}/`) ? { ...hold, resolution } : hold,
    ),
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
  sessionStorage.clear();
});

type Person = {
  isCounterStaff?: boolean;
  isOwnerAtShop?: boolean;
  operatingMode?: OperatingMode;
};

async function openTicket({
  isCounterStaff = true,
  isOwnerAtShop = false,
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
          membershipId="ada"
          canChangeProgress={false}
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

const OWNER: Person = { isCounterStaff: false, isOwnerAtShop: true };

const button = (name: string) => screen.getByRole("button", { name });
const findButton = (name: string) => screen.queryByRole("button", { name });
const press = (name: string) => fireEvent.click(button(name), { detail: 1 });

const choose = (name: RegExp) =>
  fireEvent.click(screen.getByRole("radio", { name }));

const section = () => screen.getByRole("region", { name: "Hold" });
const history = () => screen.getByRole("region", { name: "History" });

const type = (name: string, value: string) =>
  fireEvent.change(screen.getByLabelText(name), { target: { value } });

/** Fills in the form for a lost ticket and sends it. */
async function putOnHold(reason = "Lost on the bus") {
  press("Put on hold");
  choose(/has lost their ticket/);
  type("What happened?", reason);
  await submit("Put on hold");
}

/** Loads the ticket again, as happens when staff return to the window. */
async function refresh() {
  act(() => {
    focusManager.setFocused(false);
    focusManager.setFocused(true);
  });

  await settle();
}

async function submit(name: string) {
  fireEvent.click(button(name));
  await settle();
}

const HAND_OVER = "Hand over?";
const NOT_ON_HOLD = "Next: hand over the laundry";
const SETTLE_LOST = "Settle: Lost ticket";
const ACCEPT = "Accept the proof";

describe("putting a ticket on hold", () => {
  it("shows the hold and takes the collection away", async () => {
    await openTicket();
    expect(answerTo(HAND_OVER)).toBe("Yes. Compare the number first");
    expect(findButton(START)).not.toBeNull();

    await putOnHold(" Lost on the bus ");
    await screen.findByText(ON_HOLD);

    expect(backend.sent).toMatchObject([
      {
        url: "/tickets/ticket-1/holds",
        kind: "lost_ticket",
        reason: "Lost on the bus",
        membershipId: "ada",
      },
    ]);

    expect(section().textContent).toContain("Lost on the bus");
    expect(section().textContent).toContain("Budi, today 14:20");
    expect(section().textContent).toContain("the owner has settled this");
    expect(history().textContent).toContain("Put on hold: Lost ticket");
    expect(findButton(START)).toBeNull();
    expect(findButton(SETTLE_LOST)).toBeNull();

    expect(answerTo(HAND_OVER)).toBe("No, on hold. The owner has to settle it");
  });

  it("needs a kind and a reason", async () => {
    await openTicket();
    press("Put on hold");
    await submit("Put on hold");
    screen.getByText("Choose why the laundry can't be handed over");
    screen.getByText("Enter what happened");
    expect(backend.sent).toEqual([]);
  });

  it("offers only the kinds that aren't open", async () => {
    backend.ticket = withHolds(LOST);
    await openTicket();
    press("Add another hold");

    screen.getByRole("radio", { name: "The customer disputes the order" });
    expect(screen.getAllByRole("radio")).toHaveLength(1);
  });

  it("isn't offered when every kind is open", async () => {
    backend.ticket = withHolds(LOST, DISPUTE);
    await openTicket();
    expect(findButton("Add another hold")).toBeNull();
    expect(within(section()).queryAllByRole("button")).toEqual([]);
  });

  it("018 A10: is offered beside the papers", async () => {
    await openTicket();

    expect(button("Put on hold").previousElementSibling).toBe(
      button("Print bag paper"),
    );
  });

  it("starts at the first choice and ends at the hold", async () => {
    await openTicket();
    button("Put on hold").focus();
    press("Put on hold");
    expect(document.activeElement).toBe(screen.getAllByRole("radio")[0]);

    choose(/has lost their ticket/);
    type("What happened?", "Lost on the bus");
    button("Put on hold").focus();
    await submit("Put on hold");
    await screen.findByText(ON_HOLD);

    expect(document.activeElement).toBe(
      screen.getByRole("region", { name: "What to do" }),
    );
  });

  it("sends nothing while disconnected", async () => {
    await openTicket();
    press("Put on hold");
    choose(/has lost their ticket/);
    type("What happened?", "Lost on the bus");
    act(() => onlineManager.setOnline(false));
    within(section()).getByText(/^Disconnected\. Nothing can be changed/);
    expect(button("Put on hold").ariaDisabled).toBe("true");

    fireEvent.submit(screen.getByRole("form", { name: /^Put .*on hold$/ }));
    act(() => onlineManager.setOnline(true));
    await act(() => new Promise((resolve) => setTimeout(resolve, 30)));
    expect(backend.sent).toEqual([]);
  });

  it.each<[string, Person, Ticket]>([
    ["processing staff", { isCounterStaff: false }, READY],
    ["a mobile shop", { operatingMode: "mobile" }, READY],
    ["a hybrid shop", { operatingMode: "hybrid" }, READY],
    [
      "a collected ticket",
      {},
      {
        ...READY,
        status: "collected",
        collection: {
          actionId: OTHER_ID,
          staffName: "Ada",
          collectedAt: "2026-12-25T07:15:00.000Z",
        },
      },
    ],
  ])("isn't offered for %s", async (_, person, ticket) => {
    backend.ticket = ticket;
    await openTicket(person);
    expect(findButton("Put on hold")).toBeNull();
    expect(screen.queryByRole("region", { name: "Hold" })).toBeNull();
  });

  it("is shown to people who can't change it", async () => {
    backend.ticket = withHolds(LOST);

    await openTicket({
      ...OWNER,
      operatingMode: "hybrid",
    });

    screen.getByText(ON_HOLD);
    expect(within(section()).queryAllByRole("button")).toEqual([]);
  });
});

describe("settling a hold", () => {
  it("records the proof and allows the collection again", async () => {
    backend.ticket = withHolds(LOST);
    await openTicket({ isOwnerAtShop: true });
    expect(findButton(START)).toBeNull();

    press(SETTLE_LOST);
    choose(/photo or copy of the ticket that shows W-0001/);
    type("What did you see or hear?", "Showed a photo with W-0001");
    await submit(ACCEPT);
    await screen.findByText(NOT_ON_HOLD);

    expect(backend.sent).toMatchObject([
      {
        url: "/tickets/ticket-1/holds/lost/resolution",
        proof: "ticket_copy",
        note: "Showed a photo with W-0001",
        membershipId: "ada",
      },
    ]);

    expect(history().textContent).toContain("Hold settled: Lost ticket");
    expect(history().textContent).toContain("A photo or copy of the ticket");
    expect(findButton(START)).not.toBeNull();
  });

  it("needs a proof and a note", async () => {
    backend.ticket = withHolds(LOST);
    await openTicket(OWNER);
    press(SETTLE_LOST);
    await submit(ACCEPT);
    screen.getByText("Choose what shows that this is the customer");
    screen.getByText("Enter what you saw or heard");
    screen.getByText(/A name or an identity card isn't enough/);
    expect(backend.sent).toEqual([]);
  });

  it("offers the phone check only for a ticket with a number", async () => {
    backend.ticket = { ...withHolds(LOST), customerPhone: "0812 3456" };
    await openTicket(OWNER);
    press(SETTLE_LOST);
    choose(/call or message to 0812 3456, the number on this ticket/);
    type("What did you see or hear?", "It rang here");
    await submit(ACCEPT);
    await screen.findByText(NOT_ON_HOLD);
    expect(backend.sent).toMatchObject([{ proof: "phone_check" }]);
  });

  it("doesn't offer the phone check without a number", async () => {
    backend.ticket = withHolds(LOST);
    await openTicket(OWNER);
    press(SETTLE_LOST);
    expect(screen.getAllByRole("radio")).toHaveLength(1);
  });

  it("asks how a dispute was settled, without a proof", async () => {
    backend.ticket = withHolds(DISPUTE, LOST);
    await openTicket(OWNER);
    press("Settle: Dispute");
    expect(screen.queryAllByRole("radio")).toEqual([]);
    type("How was it settled with the customer?", "A new button");
    await submit("Settle the dispute");
    await screen.findByText(/Hold settled: Dispute/);

    expect(backend.sent[0]).toMatchObject({ note: "A new button" });
    expect(backend.sent[0]).not.toHaveProperty("proof");
    screen.getByText(ON_HOLD);
  });
});

describe("a change without a reply", () => {
  it("says so until the ticket shows it", async () => {
    await openTicket();
    backend.losesReplies = true;
    backend.canLoad = false;
    await putOnHold();
    await screen.findByText(UNKNOWN);
    expect(answerTo(HAND_OVER)).toBe("Not known yet. Check the hold first");
    expect(button("Put on hold").ariaDisabled).toBe("true");

    // Whether it's on hold isn't known, so nothing may be handed over.
    expect(findButton(START)).toBeNull();

    backend.canLoad = true;
    fireEvent.click(await screen.findByRole("button", { name: "Check again" }));
    await screen.findByText(ON_HOLD);
    expect(screen.queryByText(UNKNOWN)).toBeNull();
    expect(backend.sent).toHaveLength(1);
  });

  it("checks by itself once the connection is back", async () => {
    await openTicket();
    backend.losesReplies = true;
    backend.canLoad = false;
    await putOnHold();
    await screen.findByRole("button", { name: "Check again" });

    act(() => onlineManager.setOnline(false));
    backend.canLoad = true;
    act(() => onlineManager.setOnline(true));
    await screen.findByText(ON_HOLD);
  });

  it("finds out by itself that it never arrived", async () => {
    await openTicket();
    backend.arrives = false;
    backend.canLoad = false;
    await putOnHold();
    await screen.findByRole("button", { name: "Check again" });

    act(() => onlineManager.setOnline(false));
    backend.canLoad = true;
    act(() => onlineManager.setOnline(true));
    await screen.findByText("The change was not saved");
    press("Cancel");
    expect(findButton(START)).not.toBeNull();
  });

  it("finds a resolution as well", async () => {
    backend.ticket = withHolds(LOST);
    await openTicket(OWNER);
    backend.losesReplies = true;
    press(SETTLE_LOST);
    choose(/photo or copy/);
    type("What did you see or hear?", "Showed a photo");
    await submit(ACCEPT);
    await screen.findByText(NOT_ON_HOLD);
    expect(screen.queryByText("The change was not saved")).toBeNull();
  });

  it("keeps what was typed and the same ID if it never arrived", async () => {
    await openTicket();
    backend.arrives = false;
    await putOnHold();
    await screen.findByText("The change was not saved");

    backend.arrives = true;
    await submit("Put on hold");
    await screen.findByText(ON_HOLD);

    const [first, second] = backend.sent;

    expect(second).toEqual(first);
    expect(screen.queryByText("The change was not saved")).toBeNull();
  });

  it("uses a new ID for the same hold after it was settled", async () => {
    await openTicket({ isOwnerAtShop: true });
    await putOnHold();
    await screen.findByText(ON_HOLD);
    press(SETTLE_LOST);
    choose(/photo or copy/);
    type("What did you see or hear?", "Showed a photo");
    await submit(ACCEPT);
    await screen.findByText(NOT_ON_HOLD);
    await putOnHold();
    await screen.findByText(ON_HOLD);

    const [first, , again] = backend.sent;

    expect(again?.reason).toBe(first?.reason);
    expect(again?.actionId).not.toBe(first?.actionId);
  });
});

describe("a colleague's change", () => {
  it("replaces a refusal with the hold as it is now", async () => {
    await openTicket();
    backend.ticket = withHolds(LOST);
    backend.refusal = "ALREADY_HELD";
    await putOnHold();
    await screen.findByText(ON_HOLD);
    screen.getByText("Refused: ALREADY_HELD");
    screen.getByText("Washed with the trousers");

    // The refusal is about a hold that is gone by then.
    backend.ticket = withHolds({ ...LOST, resolution: PROVEN });
    await refresh();
    expect(screen.queryByText(ON_HOLD)).toBeNull();
    expect(screen.queryByText("Refused: ALREADY_HELD")).toBeNull();
    press("Cancel");
    screen.getByText(NOT_ON_HOLD);
  });

  it("keeps a refusal when the ticket couldn't be loaded", async () => {
    await openTicket();
    backend.refusal = "ALREADY_HELD";
    backend.canLoad = false;
    await putOnHold();
    await screen.findByText("Refused: ALREADY_HELD");

    backend.canLoad = true;
    backend.ticket = withHolds(LOST);
    await refresh();
    await screen.findByText(ON_HOLD);
    screen.getByText("Refused: ALREADY_HELD");
  });

  it("keeps what is being typed", async () => {
    await openTicket();
    press("Put on hold");
    choose(/disputes the order/);
    type("What happened?", "A button is missing");

    backend.ticket = withHolds(LOST);
    await refresh();
    await screen.findByText(ON_HOLD);
    await submit("Put on hold");
    await screen.findByText("A button is missing");
    expect(backend.sent).toMatchObject([{ kind: "dispute" }]);
  });

  it("asks again if the chosen hold has been opened meanwhile", async () => {
    await openTicket();
    press("Put on hold");
    choose(/has lost their ticket/);
    type("What happened?", "Lost on the bus");

    backend.ticket = withHolds(LOST);
    await refresh();
    await screen.findByText(ON_HOLD);
    await submit("Put on hold");
    screen.getByText("Choose why the laundry can't be handed over");
    expect(backend.sent).toEqual([]);
  });

  it("makes staff compare the laundry again", async () => {
    await openTicket();
    press(START);
    fireEvent.click(screen.getByRole("checkbox"));

    backend.ticket = withHolds({ ...LOST, resolution: PROVEN });
    await refresh();
    await screen.findByText(/Hold settled/);
    expect(screen.queryByRole("checkbox")).toBeNull();

    press(START);
    expect(screen.getByRole("checkbox").ariaChecked).toBe("false");
  });

  it("gives no advice to confirm a lost collection on a held ticket", async () => {
    await openTicket();
    press(START);
    fireEvent.click(screen.getByRole("checkbox"));
    backend.arrives = false;
    backend.missesActions = true;
    fireEvent.click(button("Confirm collection"), { detail: 1 });
    await screen.findByText(/^Confirm it again/);

    backend.ticket = withHolds(LOST);
    await refresh();
    await screen.findByText(ON_HOLD);
    expect(screen.queryByText(/^Confirm it again/)).toBeNull();
    screen.getByText(/The collection was not recorded/);
  });

  it("stops a collection that was about to be confirmed", async () => {
    await openTicket();
    press(START);
    fireEvent.click(screen.getByRole("checkbox"));
    backend.ticket = withHolds(LOST);
    backend.refusal = "ON_HOLD";
    fireEvent.click(button("Confirm collection"), { detail: 1 });

    await screen.findByText(
      "The collection was not recorded. Don't hand over the laundry yet",
    );

    screen.getByText(ON_HOLD);
    expect(findButton(START)).toBeNull();
  });
});

describe("collecting without the customer's ticket", () => {
  it("compares the customer with the proof instead", async () => {
    backend.ticket = withHolds({ ...LOST, resolution: PROVEN });
    await openTicket();
    press(START);

    screen.getByRole("checkbox", {
      name: "W-0001 is on the label of every bag, and this is the customer whose proof was accepted",
    });

    const question = screen.getByRole("group", {
      name: "Is this the right laundry?",
    });

    expect(question.textContent).toContain("Ibu Rina accepted this proof:");
    expect(question.textContent).toContain(PROVEN.note);
    expect(question.textContent).not.toContain("put it on hold");
  });

  it("points to a hold while there is no proof", async () => {
    backend.ticket = withHolds({ ...DISPUTE, resolution: PROVEN });
    await openTicket();
    press(START);

    screen.getByRole("checkbox", {
      name: "W-0001 is on the customer's ticket and on the label of every bag",
    });

    screen.getByText(/lost their ticket, cancel and put it on hold instead/);
  });
});

it("goes back to waiting for a proof if the ticket is lost again", async () => {
  backend.ticket = withHolds(LOST, {
    ...LOST,
    actionId: "earlier",
    resolution: PROVEN,
  });

  await openTicket();
  await waitFor(() => screen.getByText(ON_HOLD));
  expect(findButton(START)).toBeNull();
});
