import { onlineManager } from "@tanstack/react-query";
import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { DeliveryFee } from "@/lib/services/api/delivery/delivery.api";
import type {
  DeliveryTrip,
  Hold,
  Ticket,
} from "@/lib/services/api/tickets/tickets.api";
import { createFakeApi, ok, refused } from "@/lib/testing/fake-api";
import { button, press, renderPage, type } from "@/lib/testing/render-page";
import { settle } from "@/lib/testing/settle";
import {
  answerTo,
  openHistory,
  serviceButton,
  stopClock,
} from "@/lib/testing/ticket-page";
import { PendingActionsNotice } from "./pending-actions-notice";
import { TicketView } from "./ticket-view";

const TICKET = "GET /tickets/by-reference/W-0001";
const COURIERS = "GET /couriers";
const RATES = "GET /rates/current";
const DEPART = "POST /tickets/ticket-1/trips";
const DELIVERY = "POST /tickets/ticket-1/delivery";
const PENDING_KEY = "laundy.pending-departure.ticket-1";

const NEAR: DeliveryFee = { id: "near", name: "Near", amountIdr: 0 };
const FAR: DeliveryFee = { id: "far", name: "Far", amountIdr: 10_000 };

const PAID: Ticket = {
  id: "ticket-1",
  reference: "W-0001",
  customerName: "Ibu Sari",
  customerPhone: "0812 3333 4444",
  intakeAt: "2026-12-24T07:00:00.000Z",
  promisedAt: "2026-12-25T05:00:00.000Z",
  timeZone: "Asia/Jakarta",
  totalIdr: 64_000,
  status: "ready",
  readyAt: "2026-12-25T04:10:00.000Z",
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
      completedAt: "2026-12-25T04:10:00.000Z",
    },
  ],
  changes: [],
  payment: {
    actionId: "paid",
    amountIdr: 64_000,
    method: "cash",
    hasPhoto: false,
    missingPhotoReason: null,
    staffName: "Budi",
    recordedAt: "2026-12-25T04:12:00.000Z",
  },
  collection: null,
  holds: [],
  revision: 1,
  corrections: [],
  discount: null,
  delivery: {
    address: "Jl. Kenanga 12",
    note: "Green gate",
    deliverAt: "2026-12-25T10:00:00.000Z",
  },
  fee: FAR,
  pickup: null,
  deliveryChanges: [],
  trips: [],
  outAt: null,
  cancellation: null,
  recovery: null,
  checks: [],
  messages: [],
};

const UNPAID: Ticket = { ...PAID, payment: null };

const COLLECTS: Ticket = {
  ...UNPAID,
  totalIdr: 54_000,
  delivery: null,
  fee: null,
  pickup: null,
};

const DISPUTE: Hold = {
  actionId: "dispute",
  kind: "dispute",
  reason: "A button is missing",
  staffName: "Budi",
  openedAt: "2026-12-25T07:20:00.000Z",
  resolution: null,
};

const tripOf = (changes: Partial<DeliveryTrip> = {}): DeliveryTrip => ({
  actionId: "trip-1",
  courierName: "Budi",
  staffName: "Ratna",
  departedAt: "2026-12-25T07:30:00.000Z",
  outcome: null,
  ...changes,
});

const out = (trip = tripOf()): Ticket => ({
  ...PAID,
  status: "out_for_delivery",
  outAt: trip.departedAt,
  trips: [trip],
});

const api = createFakeApi();
let ticket: Ticket;

/** What the backend does with a departure. */
const depart = ({ actionId, courierName }: Record<string, unknown>) =>
  out(
    tripOf({
      actionId: actionId as string,
      courierName: (courierName as string | undefined) ?? "Budi",
    }),
  );

// 14:30 at the shop.
stopClock();

beforeEach(() => {
  ticket = PAID;
  api.on[TICKET] = () => ok(ticket);

  api.on[COURIERS] = ok([
    { membershipId: "budi", name: "Budi" },
    { membershipId: "ratna", name: "Ratna" },
  ]);

  api.on[RATES] = ok({
    version: 1,
    services: [],
    promos: [],
    deliveryFees: [NEAR, FAR],
  });

  api.on[DEPART] = (body) => {
    ticket = depart(body);

    return ok(ticket);
  };
});

afterEach(() => {
  act(() => onlineManager.setOnline(true));
  sessionStorage.clear();
  localStorage.clear();
});

const open = ({
  isCounterStaff = true,
  isOwnerAtShop = false,
  offersDelivery = true,
} = {}) =>
  renderPage(() => (
    <TicketView
      reference="W-0001"
      membershipId="ratna"
      canChangeProgress
      isCounterStaff={isCounterStaff}
      isOwnerAtShop={isOwnerAtShop}
      shop={{
        id: "shop-a",
        name: "Melati",
        operatingMode: "web",
        offersDelivery,
      }}
    />
  ));

const shows = (text: string | RegExp) => screen.queryAllByText(text).length > 0;

const has = (name: string | RegExp) =>
  screen.queryByRole("button", { name }) !== null;

const choose = (name: string | RegExp) =>
  fireEvent.click(screen.getByRole("radio", { name }));

const tick = (name: string | RegExp) =>
  fireEvent.click(screen.getByRole("checkbox", { name }));

const historyTitles = () => {
  openHistory();

  return [
    ...screen
      .getByRole("region", { name: "History" })
      .querySelectorAll("li p:first-child"),
  ].map(({ textContent }) => textContent);
};

const total = () => document.querySelector("form output")?.textContent;

async function sendOut() {
  await press("Send out");
  choose("Budi");
  tick("W-0001 is on the label of every bag");
  await press("Record the departure");
}

describe("025 D18: sending an order out", () => {
  it("asks who takes it and to compare, before anything is sent", async () => {
    await open();
    expect(answerTo("Send out?")).toBe("Yes. Compare the number first");

    await press("Send out");
    expect(document.activeElement).toBe(screen.getAllByRole("radio")[0]);

    await press("Record the departure");
    expect(shows("Choose who takes it")).toBe(true);
    expect(shows("Compare the number first, then tick the box")).toBe(true);

    choose("Someone else");
    tick("W-0001 is on the label of every bag");
    await press("Record the departure");
    expect(shows("Enter who takes it")).toBe(true);
    expect(api.sent).toEqual([]);

    type("Name of the courier", " GoSend, Pak Budi ");
    await press("Record the departure");

    expect(api.sent).toEqual([
      {
        url: "/tickets/ticket-1/trips",
        actionId: expect.any(String) as string,
        membershipId: "ratna",
        expectedRevision: 1,
        courierName: "GoSend, Pak Budi",
      },
    ]);

    expect(shows("Give the bag to GoSend, Pak Budi now")).toBe(true);

    expect(answerTo("Delivered?")).toBe(
      "On its way. GoSend, Pak Budi took it at 14:30",
    );

    expect(sessionStorage.getItem(PENDING_KEY)).toBeNull();
  });

  it("sends a colleague by their membership", async () => {
    await open();
    await sendOut();

    expect(api.sent[0]).toMatchObject({ courierId: "budi" });
    expect(api.sent[0]).not.toHaveProperty("courierName");
  });

  it.each<[string, Partial<Ticket>, string]>([
    ["unpaid", { payment: null }, "No, wait. Take the payment first"],
    [
      "unfinished",
      {
        status: "in_progress",
        readyAt: null,
        lines: PAID.lines.map((line) => ({
          ...line,
          progress: "in_progress" as const,
        })),
      },
      "No, wait. Finish the Bed Cover first",
    ],
    ["held", { holds: [DISPUTE] }, "No, on hold. The owner has to settle it"],
  ])("doesn't send out an order that is %s", async (_, changes, answer) => {
    ticket = { ...PAID, ...changes };
    await open();

    expect(answerTo("Send out?")).toBe(answer);
    expect(has("Send out")).toBe(false);
  });

  it("never offers to hand it over at the counter", async () => {
    await open();
    expect(has(/hand over/i)).toBe(false);
    expect(shows(/hand over/i)).toBe(false);
  });

  it("waits for the connection", async () => {
    await open();
    await press("Send out");
    act(() => onlineManager.setOnline(false));

    expect(button("Record the departure").getAttribute("aria-disabled")).toBe(
      "true",
    );

    expect(shows(/Nothing can leave until the connection is back/)).toBe(true);
  });

  it("compares again if the address changed meanwhile", async () => {
    const queryClient = await open();

    await press("Send out");
    ticket = { ...PAID, revision: 2 };
    await act(() => queryClient.invalidateQueries());
    await settle();

    expect(has("Record the departure")).toBe(false);
    expect(has("Send out")).toBe(true);
  });

  it("is only for the counter", async () => {
    await open({ isCounterStaff: false });
    expect(has("Send out")).toBe(false);
    expect(has("Change the delivery")).toBe(false);
  });
});

describe("025 D18: a lost reply to a departure", () => {
  it("finds out that it was recorded", async () => {
    api.on[DEPART] = (body) => {
      const actionId = body.actionId as string;

      ticket = depart(body);

      api.on[`GET /actions/${actionId}`] = ok({
        actionId,
        kind: "departure",
        ticket,
      });

      return "no reply";
    };

    await open();
    await sendOut();

    await waitFor(() =>
      expect(shows("This departure had been recorded")).toBe(true),
    );

    expect(api.sent).toHaveLength(1);
    expect(has("Send out")).toBe(false);
  });

  it("says to keep the bag until it is known, and never sends twice", async () => {
    let actionId = "";

    api.on[DEPART] = (body) => {
      actionId = body.actionId as string;
      api.on[`GET /actions/${actionId}`] = "no reply";

      return "no reply";
    };

    await open();
    await sendOut();

    expect(shows("Outcome unknown. Don't give the bag to anyone yet")).toBe(
      true,
    );

    expect(answerTo("Send out?")).toBe("Not known yet. Don't hand it over yet");
    expect(has("Send out")).toBe(false);
    expect(has("Record the departure")).toBe(false);
    expect(has("Change the delivery")).toBe(false);
    expect(shows(/Give the bag to/)).toBe(false);
    expect(shows(/hand over the laundry now/i)).toBe(false);

    api.on[`GET /actions/${actionId}`] = refused(404, "NOT_FOUND");
    await press("Check again");

    expect(
      shows("The departure was not recorded. Don't give the bag away yet"),
    ).toBe(true);

    api.on[DEPART] = (body) => {
      ticket = depart(body);

      return ok(ticket);
    };

    await sendOut();
    expect(api.sent).toHaveLength(2);
    expect(api.sent[1]).toEqual(api.sent[0]);
    expect(shows("Give the bag to Budi now")).toBe(true);
  });

  it("points back to it from the list", async () => {
    api.on[DEPART] = ({ actionId }) => {
      api.on[`GET /actions/${actionId as string}`] = "no reply";

      return "no reply";
    };

    await open();
    await sendOut();
    await renderPage(() => <PendingActionsNotice shopId="shop-a" />);

    expect(shows("Check a departure")).toBe(true);
    expect(shows(/Don't give the bag to anyone/)).toBe(true);
    expect(screen.getByRole("link", { name: "W-0001" })).toBeTruthy();
  });

  it("stops the second of two colleagues", async () => {
    api.on[DEPART] = () => {
      ticket = out(tripOf({ actionId: "other" }));

      return refused(409, "OUT_FOR_DELIVERY");
    };

    await open();
    await sendOut();

    expect(shows("Don't give the bag to anyone")).toBe(true);
    expect(shows(/^Give the bag to/)).toBe(false);
  });
});

describe("025 D18: how a trip ends", () => {
  const RESULT = "POST /tickets/ticket-1/trips/trip-1/result";

  beforeEach(() => {
    ticket = out();
  });

  it("locks the order while it is out", async () => {
    await open({ isOwnerAtShop: true });

    expect(has("Reopen Bed Cover")).toBe(false);
    expect(has(/Correct|Cancel this order|Change the delivery/)).toBe(false);
    expect(has("Put on hold")).toBe(true);
    expect(has("Print the courier's slip")).toBe(true);
  });

  it("records who received it, and closes the order", async () => {
    api.on[RESULT] = ({ actionId, receivedBy }) => {
      const ended = {
        actionId: actionId as string,
        staffName: "Ratna",
        endedAt: "2026-12-25T07:30:00.000Z",
      };

      ticket = {
        ...PAID,
        status: "collected",
        collection: {
          actionId: ended.actionId,
          staffName: "Ratna",
          collectedAt: ended.endedAt,
        },
        trips: [
          tripOf({
            outcome: {
              ...ended,
              result: "delivered",
              receivedBy: receivedBy as string,
              returnReason: null,
            },
          }),
        ],
      };

      return ok(ticket);
    };

    await open();
    await press("Delivered");

    expect(document.activeElement).toBe(
      screen.getByLabelText("Name of the person"),
    );

    await press("Record as delivered");
    expect(shows("Enter who received it")).toBe(true);
    expect(api.sent).toEqual([]);

    type("Name of the person", "Pak Dedi");
    await press("Record as delivered");

    expect(api.sent).toEqual([
      {
        url: "/tickets/ticket-1/trips/trip-1/result",
        actionId: expect.any(String) as string,
        membershipId: "ratna",
        result: "delivered",
        receivedBy: "Pak Dedi",
      },
    ]);

    expect(answerTo("Delivered?")).toBe(
      "Yes. Pak Dedi received it, recorded by Ratna at 14:30",
    );

    expect(has("Send out")).toBe(false);
    expect(has("Print the courier's slip")).toBe(false);
    expect(historyTitles()).toContain("Delivered to Pak Dedi");
  });

  it("lets it leave again after it was brought back", async () => {
    api.on[RESULT] = ({ actionId, reason }) => {
      ticket = {
        ...PAID,
        trips: [
          tripOf({
            outcome: {
              actionId: actionId as string,
              result: "brought_back",
              receivedBy: null,
              returnReason: reason as string,
              staffName: "Ratna",
              endedAt: "2026-12-25T07:30:00.000Z",
            },
          }),
        ],
      };

      return ok(ticket);
    };

    await open();
    await press("Brought back");
    await press("Record as brought back");
    expect(shows("Enter why it was brought back")).toBe(true);

    type("Why was it brought back?", "Nobody home");
    await press("Record as brought back");

    expect(api.sent[0]).toMatchObject({
      result: "brought_back",
      reason: "Nobody home",
    });

    expect(shows("Brought back at 14:30: Nobody home")).toBe(true);
    expect(answerTo("Send out?")).toBe("Yes. Compare the number first");
    expect(has("Change the delivery")).toBe(true);

    await sendOut();
    expect(shows("Give the bag to Budi now")).toBe(true);
  });

  it("asks nothing about the trip while the order is on hold", async () => {
    ticket = { ...out(), holds: [DISPUTE] };
    await open();

    expect(has("Delivered")).toBe(false);
    expect(has("Brought back")).toBe(false);
    expect(answerTo("Delivered?")).toBe("No, on hold. Budi took it at 14:30");
  });

  it("keeps the laundry where it is while a result isn't known", async () => {
    api.on[RESULT] = () => {
      api.on[TICKET] = "no reply";

      return "no reply";
    };

    await open();
    await press("Delivered");
    type("Name of the person", "Pak Dedi");
    await press("Record as delivered");

    expect(shows("Outcome unknown")).toBe(true);
    expect(shows(/Leave the laundry where it is/)).toBe(true);
    expect(has("Send out")).toBe(false);
  });
});

describe("025 D9, D10, D18: changing how it gets there", () => {
  beforeEach(() => {
    api.on[DELIVERY] = refused(409, "TICKET_CHANGED");
  });

  it("brings an order for collection to the customer, for a fee", async () => {
    ticket = COLLECTS;
    await open();
    await press("Bring it to the customer");

    expect(total()).toBe("Rp54,000");
    await press("Save the change");

    for (const missing of [
      "Enter the address",
      "Enter a date and time",
      "Choose what the delivery costs",
      "Do this first, then tick the box",
    ]) {
      expect(shows(missing)).toBe(true);
    }

    expect(api.sent).toEqual([]);

    type("Address", "Jl. Melati 5");
    choose("Today 17:00");
    choose("Far, Rp10,000");
    tick(/^I called 0812 3333 4444/);
    expect(total()).toBe("Rp64,000");
    await press("Save the change");

    expect(api.sent).toEqual([
      {
        url: "/tickets/ticket-1/delivery",
        actionId: expect.any(String) as string,
        membershipId: "ratna",
        ticketId: undefined,
        expectedRevision: 1,
        isConfirmed: true,
        delivery: {
          address: "Jl. Melati 5",
          deliverAt: "2026-12-25T10:00:00.000Z",
          feeId: "far",
        },
      },
    ]);
  });

  it("only asks to call the customer about another address", async () => {
    ticket = UNPAID;
    await open();
    await press("Change the delivery");
    await press("Save the change");
    expect(shows(/^Nothing is different yet/)).toBe(true);

    choose("Near, Rp0");
    await press("Save the change");
    expect(api.sent).toHaveLength(1);
    expect(api.sent[0]).not.toHaveProperty("isConfirmed");

    expect(api.sent[0]).toMatchObject({
      delivery: { address: "Jl. Kenanga 12", feeId: "near" },
    });
  });

  it("lets the customer collect it after all", async () => {
    ticket = UNPAID;
    await open();
    await press("Change the delivery");
    choose("Collects at the shop");
    expect(total()).toBe("Rp54,000");
    await press("Save the change");
    expect(api.sent[0]).toMatchObject({ delivery: null });
  });

  describe("026 P8: an order that was fetched", () => {
    const FETCHED: Ticket = { ...UNPAID, pickup: { reference: "J-0001" } };

    beforeEach(() => {
      api.on[RATES] = ok({
        version: 1,
        services: [],
        promos: [],
        deliveryFees: [NEAR, FAR],
        pickupFees: [NEAR, FAR],
      });
    });

    it("still has a fee when the customer collects it", async () => {
      ticket = FETCHED;
      await open();
      await press("Change the delivery");
      choose("Collects at the shop");
      // The same as before, until staff choose another.
      expect(total()).toBe("Rp64,000");
      choose("Near, Rp0");
      expect(total()).toBe("Rp54,000");
      await press("Save the change");

      expect(api.sent[0]).toMatchObject({
        delivery: null,
        pickupFeeId: "near",
      });
    });

    it("pays one fee for both ways", async () => {
      ticket = {
        ...FETCHED,
        totalIdr: 64_000,
        delivery: null,
      };

      await open();
      expect(shows("Pickup: Far")).toBe(true);
      await press("Bring it to the customer");
      type("Address", "Jl. Melati 5");
      choose("Today 17:00");
      choose("Far, Rp10,000");
      tick(/^I called 0812 3333 4444/);
      expect(total()).toBe("Rp64,000");
      await press("Save the change");
      expect(api.sent[0]).toMatchObject({ delivery: { feeId: "far" } });
      expect(api.sent[0]).not.toHaveProperty("pickupFeeId");
    });

    it("says where it came from", async () => {
      ticket = FETCHED;
      await open();
      expect(shows("Pickup and delivery: Far")).toBe(true);
      openHistory();
      expect(shows("Taken in, from home pickup J-0001")).toBe(true);
    });
  });

  it("asks for a phone number if the order has none", async () => {
    ticket = { ...COLLECTS, customerPhone: null };
    await open();
    await press("Bring it to the customer");
    tick("The customer is here and showed the ticket W-0001");
    await press("Save the change");
    expect(shows("Enter a phone number for the delivery")).toBe(true);
  });

  it("never changes the total of a paid order", async () => {
    ticket = { ...COLLECTS, payment: { ...PAID.payment!, amountIdr: 54_000 } };
    await open();
    await press("Bring it to the customer");

    // The only free one, so there is nothing to choose.
    expect(shows(/Rp10,000/)).toBe(false);

    expect(shows("This order is paid, so its total stays the same.")).toBe(
      true,
    );

    expect(total()).toBe("Rp54,000");
  });

  it("can't bring a paid order without a free delivery", async () => {
    ticket = { ...COLLECTS, payment: { ...PAID.payment!, amountIdr: 54_000 } };

    api.on[RATES] = ok({
      version: 1,
      services: [],
      promos: [],
      deliveryFees: [FAR],
    });

    await open();
    await press("Bring it to the customer");

    expect(shows(/The shop has no free delivery/)).toBe(true);
    await press("Go back");
    expect(has("Bring it to the customer")).toBe(true);
  });

  it("025 D1: shows nothing of it in a shop that doesn't deliver", async () => {
    ticket = COLLECTS;
    await open({ offersDelivery: false });

    expect(shows(/deliver|courier/i)).toBe(false);
    expect(has("Bring it to the customer")).toBe(false);
    expect(serviceButton("Reopen Bed Cover")).toBeTruthy();
  });
});
