import { act, fireEvent, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { DeliveryFee } from "@/lib/services/api/delivery/delivery.api";
import type { ShopSession } from "@/lib/services/api/shop/shop.api";
import {
  createFakeApi,
  ok,
  refused,
  shopSession,
} from "@/lib/testing/fake-api";
import {
  button,
  field,
  press,
  renderPage,
  type,
} from "@/lib/testing/render-page";
import { settle } from "@/lib/testing/settle";
import { promise, stopClock } from "@/lib/testing/ticket-page";
import { Intake } from "./intake";

const RATES = "GET /rates/current";
const SAVE = "POST /tickets";
const SEARCH = "POST /customers/search";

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
  });

const api = createFakeApi();

stopClock();

beforeEach(() => {
  api.on[RATES] = rates();
  api.on[SEARCH] = ok([]);
  // What was sent matters here, not the page after it.
  api.on[SAVE] = refused(400);
  vi.stubGlobal("print", vi.fn());
});

afterEach(() => {
  sessionStorage.clear();
  vi.unstubAllGlobals();
});

const open = (changes: Partial<ShopSession["shop"]> = {}) =>
  renderPage(() => (
    <Intake shop={{ ...shopSession().shop, ...changes }} membershipId="ratna" />
  ));

const choose = (name: string) =>
  fireEvent.click(screen.getByRole("radio", { name }));

const shows = (text: string | RegExp) => screen.queryAllByText(text).length > 0;
const total = () => document.querySelector("output")?.textContent;
/** The page also looks for customers while a name is typed. */
const saves = () => api.sent.filter(({ url }) => url === "/tickets");

/** An order for Rp21,000, promised for 28 December at 14:00. */
async function fillIn() {
  await open();
  type("Customer name", "Ibu Sari");

  fireEvent.change(screen.getByLabelText(/Washing/), {
    target: { value: "3" },
  });

  promise("28 December", "14:00");
}

function fillInDelivery() {
  choose("Home delivery");
  type("Phone number", "0812 3333 4444");
  type("Address", " Jl. Kenanga 12 ");
  type("How to find it (optional)", "Green gate");
  choose("Monday 17:00");
  choose("Far, Rp10,000");
}

describe("025 D1: a shop that doesn't deliver", () => {
  it.each<[string, DeliveryFee[] | null, Partial<ShopSession["shop"]>]>([
    ["doesn't offer it", null, {}],
    ["decides on a phone", [NEAR, FAR], { operatingMode: "hybrid" }],
  ])("asks nothing about it when it %s", async (_, fees, shop) => {
    api.on[RATES] = rates(fees);
    await open(shop);

    screen.getByLabelText("Customer name");
    expect(screen.queryByRole("radio", { name: "Home delivery" })).toBeNull();
    expect(shows(/deliver/i)).toBe(false);
  });
});

describe("025 D3: a new order that is brought to the customer", () => {
  it("is collected at the shop unless staff choose otherwise", async () => {
    await fillIn();
    expect(shows("Address")).toBe(false);
    choose("On collection");
    await press("Save and print");
    expect(saves()).toHaveLength(1);
    expect(saves()[0]).not.toHaveProperty("delivery");
  });

  it("says what is missing beside each field", async () => {
    await fillIn();
    choose("Home delivery");
    choose("Before it leaves");
    await press("Save and print");

    for (const missing of [
      "Enter a phone number for the delivery",
      "Enter the address",
      "Choose what the delivery costs",
    ]) {
      expect(shows(missing)).toBe(true);
    }

    expect(field("Address").getAttribute("aria-invalid")).toBe("true");
    expect(saves()).toEqual([]);
  });

  it("isn't planned before the laundry is finished", async () => {
    await fillIn();
    fillInDelivery();
    choose("Before it leaves");
    type("Time", "18:00");
    await press("Save and print");

    expect(shows(/^The laundry is only finished at .*28 December.*18:00/)).toBe(
      true,
    );

    expect(saves()).toEqual([]);
  });

  it("is sent with its fee in the total and in the payment", async () => {
    await fillIn();
    expect(total()).toBe("Rp21,000");
    fillInDelivery();
    expect(total()).toBe("Rp31,000");
    choose("Now");
    choose("Cash");
    await press("Rp31,000 received, save and print");

    expect(saves()[0]).toMatchObject({
      customerPhone: "0812 3333 4444",
      delivery: {
        address: "Jl. Kenanga 12",
        note: "Green gate",
        deliverAt: "2026-12-28T10:00:00.000Z",
        feeId: "far",
      },
      payment: { amountIdr: 31_000, method: "cash" },
    });
  });

  it("doesn't ask what it costs if there is one fee", async () => {
    api.on[RATES] = rates([FAR]);
    await fillIn();
    choose("Home delivery");
    expect(total()).toBe("Rp31,000");
    expect(screen.queryByRole("radio", { name: "Far, Rp10,000" })).toBeNull();
    expect(shows(/Rp10,000/)).toBe(true);
  });

  it("starts from where the last order of this customer went", async () => {
    api.on[SEARCH] = ok([
      {
        name: "Bu Dewi",
        phone: "0812 3333 4444",
        whatsappUpdates: false,
        delivery: { address: "Jl. Melati 5", note: null },
        lastOrderAt: "2026-12-20T03:00:00.000Z",
      },
    ]);

    await open();
    field("Customer name").focus();
    type("Customer name", "dewi");
    await act(() => new Promise((resolve) => setTimeout(resolve, 300)));
    await settle();
    fireEvent.click(screen.getByRole("option", { name: /Bu Dewi/ }));
    await settle();

    // It fills in the address, but never decides that the shop brings it.
    expect(shows("Address")).toBe(false);
    choose("Home delivery");
    expect(field("Address").value).toBe("Jl. Melati 5");
  });

  it("asks to confirm the total if the owner changed the fees", async () => {
    await fillIn();
    fillInDelivery();
    choose("Before it leaves");
    api.on[SAVE] = refused(409, "DELIVERY_CHANGED");
    api.on[RATES] = rates([{ id: "new", name: "Far", amountIdr: 15_000 }]);
    await press("Save and print");

    expect(shows("The fees for pickup and delivery have changed")).toBe(true);
    expect(total()).toBe("Rp36,000");
    expect(saves()).toHaveLength(1);

    api.on[SAVE] = refused(400);
    await press("Confirm Rp36,000, save and print");
    expect(saves()[1]).toMatchObject({ delivery: { feeId: "new" } });
    expect(saves()[1]?.actionId).toBe(saves()[0]?.actionId);
  });

  it("goes on without it if the shop stopped delivering", async () => {
    await fillIn();
    fillInDelivery();
    choose("Before it leaves");
    api.on[SAVE] = refused(409, "DELIVERY_CHANGED");
    api.on[RATES] = rates(null);
    await press("Save and print");

    expect(total()).toBe("Rp21,000");
    expect(shows("Address")).toBe(false);
    button("Confirm Rp21,000, save and print");
  });
});
