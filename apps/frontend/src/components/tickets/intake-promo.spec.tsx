import { fireEvent, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Promo } from "@/lib/services/api/promos/promos.api";
import {
  createFakeApi,
  ok,
  refused,
  shopSession,
} from "@/lib/testing/fake-api";
import { promoOf } from "@/lib/testing/promos";
import { button, press, renderPage } from "@/lib/testing/render-page";
import { promise, stopClock } from "@/lib/testing/ticket-page";
import { Intake } from "./intake";

const RATES = "GET /rates/current";
const SAVE = "POST /tickets";

const JANUARY = promoOf({ percent: 10 });

const BED_COVERS = promoOf({
  id: "beds",
  name: "Bed week",
  amountIdr: 5000,
  services: [{ serviceId: "bed", label: "Bed Cover" }],
});

const LARGE = promoOf({
  id: "large",
  name: "Large order",
  amountIdr: 20_000,
  minimumIdr: 50_000,
});

const PROMOS = [JANUARY, BED_COVERS, LARGE];

const rates = (promos: Promo[] = PROMOS) =>
  ok({
    version: 1,
    services: [
      { serviceId: "wash", label: "Washing", unit: "kg", amountIdr: 7000 },
      {
        serviceId: "bed",
        label: "Bed Cover",
        unit: "piece",
        amountIdr: 25_000,
      },
    ],
    promos,
  });

const api = createFakeApi();

stopClock();

beforeEach(() => {
  api.on[RATES] = rates();
  // What was sent matters here, not the page after it.
  api.on[SAVE] = refused(400);
  vi.stubGlobal("print", vi.fn());
});

afterEach(() => {
  sessionStorage.clear();
  vi.unstubAllGlobals();
});

const { shop } = shopSession();

const open = () =>
  renderPage(() => <Intake shop={shop} membershipId="ratna" />);

const quantity = (service: string, value: string) =>
  fireEvent.change(screen.getByLabelText(new RegExp(service)), {
    target: { value },
  });

const choose = (name: string) =>
  fireEvent.click(screen.getByRole("radio", { name }));

async function fillIn() {
  await open();

  fireEvent.change(screen.getByLabelText("Customer name"), {
    target: { value: "Ibu Sari" },
  });

  promise("28 December", "14:00");
  quantity("Washing", "3");
  quantity("Bed Cover", "1");
}

const promos = () =>
  within(screen.getByRole("radiogroup", { name: "Promo" }))
    .getAllByRole("radio")
    .map((radio) => {
      const row = radio.closest("[data-slot=field]");
      const isDisabled = radio.hasAttribute("data-disabled");

      return `${isDisabled ? "off: " : ""}${row?.textContent}`;
    });

const total = () => document.querySelector("output")?.textContent;
/** The page also looks for customers while a name is typed. */
const saves = () => api.sent.filter(({ url }) => url === "/tickets");
const sentLast = () => saves().at(-1);

describe("023 A12: a promo on a new order", () => {
  it("isn't asked about in a shop without promos", async () => {
    api.on[RATES] = rates([]);
    await open();
    expect(screen.queryByRole("radiogroup", { name: "Promo" })).toBeNull();
  });

  it("shows what each one does to this order", async () => {
    await open();

    expect(promos()).toEqual([
      "No promo",
      "off: Promo Januari10% off the whole order. Enter the services first",
      "off: Bed weekRp5,000 off Bed Cover. Enter the services first",
      "off: Large orderRp20,000 off the whole order, from Rp50,000. Enter the services first",
    ]);

    quantity("Washing", "3");
    quantity("Bed Cover", "1");

    expect(promos()).toEqual([
      "No promo",
      "Promo Januari10% off the whole order−Rp4,600",
      "Bed weekRp5,000 off Bed Cover−Rp5,000",
      "off: Large orderRp20,000 off the whole order, from Rp50,000. Rp4,000 short of Rp50,000",
    ]);

    expect(total()).toBe("Rp46,000");
  });

  it("sends the chosen one, with the payment after the discount", async () => {
    await fillIn();
    choose("Promo Januari");
    expect(total()).toBe("Rp41,400");
    choose("Now");
    choose("Cash");
    await press("Rp41,400 received, save and print");

    expect(sentLast()).toMatchObject({
      promoId: "january",
      payment: { amountIdr: 41_400, method: "cash" },
    });
  });

  it("sends none unless staff choose one", async () => {
    await fillIn();
    choose("On collection");
    await press("Save and print");
    expect(saves()).toHaveLength(1);
    expect(sentLast()).not.toHaveProperty("promoId");
  });

  it("refuses one that stopped fitting, until it fits or is taken off", async () => {
    await fillIn();
    choose("On collection");
    choose("Bed week");
    quantity("Bed Cover", "");
    expect(total()).toBe("Rp21,000");

    expect(promos()[2]).toBe(
      "Bed weekRp5,000 off Bed Cover. None on this order",
    );

    await press("Save and print");

    expect(screen.getByRole("alert").textContent).toBe(
      "Bed week doesn't fit this order. Choose another one, or no promo",
    );

    expect(saves()).toEqual([]);

    quantity("Bed Cover", "1");
    expect(screen.queryByRole("alert")).toBeNull();
    await press("Save and print");
    expect(sentLast()).toMatchObject({ promoId: "beds" });

    quantity("Bed Cover", "");
    choose("No promo");
    await press("Save and print");
    expect(saves()).toHaveLength(2);
    expect(sentLast()).not.toHaveProperty("promoId");
  });

  it("asks to confirm the total without a promo that has ended", async () => {
    await fillIn();
    choose("On collection");
    choose("Promo Januari");
    api.on[SAVE] = refused(409, "PROMO_NOT_VALID");
    api.on[RATES] = rates([BED_COVERS]);
    await press("Save and print");

    screen.getByText("The promo can't be given any more");
    expect(total()).toBe("Rp46,000");
    expect(promos()).toHaveLength(2);
    expect(saves()).toHaveLength(1);
    button("Confirm Rp46,000, save and print");

    api.on[SAVE] = refused(400);
    await press("Confirm Rp46,000, save and print");
    expect(sentLast()).not.toHaveProperty("promoId");
    expect(sentLast()?.actionId).toBe(saves()[0]?.actionId);
  });
});
