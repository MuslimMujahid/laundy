import { fireEvent, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PickupOrder } from "@/components/pickups/pickup-order";
import type { DeliveryFee } from "@/lib/services/api/delivery/delivery.api";
import type { Pickup } from "@/lib/services/api/pickups/pickups.api";
import type { Ticket } from "@/lib/services/api/tickets/tickets.api";
import {
  createFakeApi,
  ok,
  refused,
  shopSession,
} from "@/lib/testing/fake-api";
import { pickupOf } from "@/lib/testing/pickups";
import { field, press, renderPage } from "@/lib/testing/render-page";
import { settle } from "@/lib/testing/settle";
import { stopClock } from "@/lib/testing/ticket-page";

const RATES = "GET /rates/current";
const PICKUP = "GET /pickups/pickup-1";
const SAVE = "POST /tickets";

const NEAR: DeliveryFee = { id: "near", name: "Near", amountIdr: 0 };
const FAR: DeliveryFee = { id: "far", name: "Far", amountIdr: 10_000 };

const rates = (deliveryFees: DeliveryFee[] | null = [NEAR, FAR]) =>
  ok({
    version: 1,
    services: [
      { serviceId: "wash", label: "Washing", unit: "kg", amountIdr: 7000 },
    ],
    promos: [],
    deliveryFees,
    pickupFees: [NEAR, FAR],
  });

const HERE = pickupOf({ state: "at_shop", revision: 2 });

const ENDED: Pickup = {
  ...HERE,
  state: "ordered",
  revision: 3,
  endedAt: "2026-12-25T07:30:00.000Z",
  ticketReference: "W-0031",
};

const TICKET: Ticket = {
  id: "ticket-1",
  reference: "W-0031",
  customerName: "Ibu Sari",
  customerPhone: "0812 3333 4444",
  intakeAt: "2026-12-25T07:30:00.000Z",
  promisedAt: "2026-12-26T10:00:00.000Z",
  timeZone: "Asia/Jakarta",
  totalIdr: 21_000,
  status: "received",
  readyAt: null,
  revision: 1,
  lines: [
    {
      id: "wash",
      serviceId: "wash",
      label: "Washing",
      unit: "kg",
      quantity: 300,
      unitPriceIdr: 7000,
      amountIdr: 21_000,
      progress: "received",
      revision: 1,
      completedAt: null,
    },
  ],
  changes: [],
  payment: null,
  collection: null,
  holds: [],
  corrections: [],
  discount: null,
  delivery: null,
  fee: NEAR,
  pickup: { reference: "J-0001" },
  deliveryChanges: [],
  trips: [],
  outAt: null,
  cancellation: null,
  recovery: null,
  checks: [],
  messages: [],
};

const api = createFakeApi();
let pickup: Pickup;

stopClock();

beforeEach(() => {
  pickup = HERE;
  api.on[RATES] = rates();
  api.on[PICKUP] = () => ok(pickup);
  api.on["GET /shop-session"] = refused(401);
  api.on["GET /tickets/by-reference/W-0031"] = ok(TICKET);
  api.on["GET /shop-details"] = refused(403);
  // What was sent matters here, not the page after it.
  api.on[SAVE] = refused(400);
  vi.stubGlobal("print", vi.fn());
});

afterEach(() => {
  sessionStorage.clear();
  vi.unstubAllGlobals();
});

const open = () =>
  renderPage(() => (
    <PickupOrder
      pickupId="pickup-1"
      shop={{ ...shopSession().shop, offersPickup: true }}
      membershipId="ratna"
    />
  ));

const choose = (name: string) =>
  fireEvent.click(screen.getByRole("radio", { name }));

const shows = (text: string | RegExp) => screen.queryAllByText(text).length > 0;
const total = () => document.querySelector("output")?.textContent;
const saves = () => api.sent.filter(({ url }) => url === "/tickets");

/** Weighs 3 kg for Rp21,000. */
async function weigh() {
  await open();

  fireEvent.change(screen.getByLabelText(/Washing/), {
    target: { value: "3" },
  });

  choose("Tomorrow 17:00");
}

describe("026 P5, P7: the order of a bag that was fetched", () => {
  it("starts from the request, and needs a fee", async () => {
    await weigh();
    expect(shows(/^For J-0001, fetched from the customer/)).toBe(true);
    expect(field("Customer name").value).toBe("Ibu Sari");
    choose("On collection");
    await press("Save and print");
    expect(shows("Choose what the pickup costs")).toBe(true);
    expect(saves()).toEqual([]);

    choose("Far, Rp10,000");
    expect(total()).toBe("Rp31,000");
    await press("Save and print");

    expect(saves()[0]).toMatchObject({
      customerName: "Ibu Sari",
      customerPhone: "0812 3333 4444",
      pickup: { pickupId: "pickup-1", feeId: "far" },
    });

    expect(saves()[0]).not.toHaveProperty("delivery");
  });

  it("goes back to the same address, for one fee", async () => {
    await weigh();
    choose("Home delivery");
    expect(field("Address").value).toBe("Jl. Kenanga 12");
    expect(field("How to find it (optional)").value).toBe("Green gate");

    expect(
      screen.getAllByRole("radio", { name: "Far, Rp10,000" }),
    ).toHaveLength(1);

    choose("Far, Rp10,000");
    choose("Tomorrow 20:00");
    choose("Before it leaves");
    expect(total()).toBe("Rp31,000");
    await press("Save and print");

    expect(saves()[0]).toMatchObject({
      delivery: { address: "Jl. Kenanga 12", feeId: "far" },
      pickup: { pickupId: "pickup-1" },
    });

    expect(saves()[0]?.pickup).not.toHaveProperty("feeId");
  });

  it("can be made while the shop doesn't deliver", async () => {
    api.on[RATES] = rates(null);
    await weigh();
    expect(screen.queryByRole("radio", { name: "Home delivery" })).toBeNull();
    choose("Near, Rp0");
    choose("On collection");
    await press("Save and print");
    expect(saves()[0]).toMatchObject({ pickup: { feeId: "near" } });
  });
});

describe("026 P4, P6: a request that is over", () => {
  it("has no form, only the way to the order", async () => {
    pickup = ENDED;
    await open();
    expect(shows("This bag is an order already")).toBe(true);

    expect(
      screen.getByRole("link", { name: "W-0031" }).getAttribute("href"),
    ).toBe("/tickets/W-0031");

    expect(screen.queryByLabelText("Customer name")).toBeNull();
  });

  it("says what to do if the laundry came after a cancellation", async () => {
    pickup = { ...ENDED, state: "cancelled", ticketReference: null };
    await open();
    expect(shows("This request was cancelled")).toBe(true);
    expect(shows(/take it in as a new ticket/)).toBe(true);
  });

  it("never becomes a second order when a colleague was first", async () => {
    await weigh();
    choose("Near, Rp0");
    choose("On collection");

    api.on[SAVE] = () => {
      pickup = ENDED;

      return refused(409, "PICKUP_CHANGED");
    };

    await press("Save and print");
    await settle();
    expect(shows("Someone else was first")).toBe(true);

    expect(screen.getAllByRole("link", { name: "home pickups" })).toHaveLength(
      1,
    );

    // What was typed can still be read, but not sent again.
    expect(shows(/^This request is over/)).toBe(true);
    await press("Save and print");
    expect(saves()).toHaveLength(1);
  });

  it("P12: shows the saved ticket after a lost reply", async () => {
    await weigh();
    choose("Near, Rp0");
    choose("On collection");

    // It was saved, so the request is over, which isn't a colleague's doing.
    api.on[SAVE] = ({ actionId }) => {
      pickup = ENDED;
      api.on[`GET /actions/${String(actionId)}`] = ok({ ticket: TICKET });

      return "no reply";
    };

    await press("Save and print");
    await settle();

    screen.getByRole("heading", { name: "Ticket saved" });
    expect(shows("Someone else was first")).toBe(false);

    expect(shows("It replaces J-0001, so take that off the bag")).toBe(true);
    expect(saves()).toHaveLength(1);
  });
});
