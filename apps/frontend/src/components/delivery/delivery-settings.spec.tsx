import { onlineManager } from "@tanstack/react-query";
import { act, fireEvent, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { DeliverySettings } from "@/lib/services/api/delivery/delivery.api";
import { createFakeApi, ok, refused } from "@/lib/testing/fake-api";
import { button, press, renderPage } from "@/lib/testing/render-page";
import { settle } from "@/lib/testing/settle";
import { DeliverySettingsPage } from "./delivery-settings";

const LOAD = "GET /delivery-settings";
const SAVE = "POST /delivery-settings";

const NONE: DeliverySettings = {
  version: 0,
  offersDelivery: false,
  offersPickup: false,
  fees: [],
  savedAt: null,
  staffName: null,
};

const OFFERED: DeliverySettings = {
  version: 2,
  offersDelivery: true,
  offersPickup: false,
  fees: [
    { id: "near", name: "Near", amountIdr: 0 },
    { id: "far", name: "Far", amountIdr: 10_000 },
  ],
  savedAt: "2026-12-25T07:00:00.000Z",
  staffName: "Bu Ratna",
};

const api = createFakeApi();
let settings: DeliverySettings;

beforeEach(() => {
  settings = NONE;
  api.on[LOAD] = () => ok(settings);

  api.on[SAVE] = (body) => {
    const { offersDelivery, offersPickup, fees } =
      body as unknown as DeliverySettings;

    settings = {
      ...OFFERED,
      version: settings.version + 1,
      offersDelivery,
      offersPickup,
      fees: fees.map((fee, index) => ({ ...fee, id: `new-${index}` })),
    };

    return ok(settings);
  };
});

afterEach(() => act(() => onlineManager.setOnline(true)));

const open = () =>
  renderPage(() => (
    <DeliverySettingsPage membershipId="ratna" timeZone="Asia/Jakarta" />
  ));

const shows = (text: string | RegExp) => screen.queryAllByText(text).length > 0;

const offer = () =>
  fireEvent.click(
    screen.getByRole("checkbox", {
      name: "This shop brings laundry to customers",
    }),
  );

const fields = (label: "Name" | "Rupiah") =>
  screen.queryAllByLabelText<HTMLInputElement>(label);

const fill = (label: "Name" | "Rupiah", index: number, value: string) =>
  fireEvent.change(fields(label)[index] as HTMLInputElement, {
    target: { value },
  });

describe("025 D1, D15: whether the shop delivers", () => {
  it("is off at first, and asks for fees once it is on", async () => {
    await open();
    expect(fields("Name")).toEqual([]);

    await press("Save");
    expect(shows("Nothing is different yet.")).toBe(true);

    offer();
    expect(fields("Name")).toHaveLength(1);
    await press("Save");
    expect(shows("Give the fee a name")).toBe(true);
    expect(shows("Enter whole rupiah from 0 to 1,000,000")).toBe(true);
    expect(api.sent).toEqual([]);

    fill("Name", 0, "Near");
    fill("Rupiah", 0, "0");
    await press("Add a fee");
    fill("Name", 1, " near ");
    fill("Rupiah", 1, "10.000");
    await press("Save");
    expect(shows("Another fee already has this name")).toBe(true);

    fill("Name", 1, "Far");
    await press("Save");

    expect(api.sent).toEqual([
      {
        url: "/delivery-settings",
        actionId: expect.any(String) as string,
        membershipId: "ratna",
        expectedVersion: 0,
        offersDelivery: true,
        offersPickup: false,
        fees: [
          { name: "Near", amountIdr: 0 },
          { name: "Far", amountIdr: 10_000 },
        ],
      },
    ]);

    expect(shows("Settings saved")).toBe(true);
  });

  it("needs a fee, even if that is nothing", async () => {
    settings = { ...OFFERED, fees: OFFERED.fees.slice(0, 1) };
    await open();
    await press("Remove fee 1");
    expect(document.activeElement).toBe(button("Add a fee"));
    await press("Save");
    expect(shows("Add at least one fee. It can be 0.")).toBe(true);
    expect(api.sent).toEqual([]);
  });

  it("026 P1: can fetch laundry without bringing it back", async () => {
    await open();

    fireEvent.click(
      screen.getByRole("checkbox", {
        name: "This shop fetches laundry from customers",
      }),
    );

    // It needs a fee as well.
    expect(fields("Name")).toHaveLength(1);
    fill("Name", 0, "Near");
    fill("Rupiah", 0, "0");
    await press("Save");

    expect(api.sent[0]).toMatchObject({
      offersPickup: true,
      offersDelivery: false,
      fees: [{ name: "Near", amountIdr: 0 }],
    });
  });

  it("keeps the fees for later when it is turned off", async () => {
    settings = OFFERED;
    await open();
    expect(shows(/^Set by Bu Ratna/)).toBe(true);
    offer();
    expect(fields("Name")).toEqual([]);
    await press("Save");

    expect(api.sent[0]).toMatchObject({
      expectedVersion: 2,
      offersDelivery: false,
      fees: [
        { name: "Near", amountIdr: 0 },
        { name: "Far", amountIdr: 10_000 },
      ],
    });

    expect(
      shows("Customers bring and collect new orders themselves from now on."),
    ).toBe(true);
  });

  it("doesn't save over what another owner did", async () => {
    settings = OFFERED;
    await open();
    fill("Rupiah", 1, "12.000");

    api.on[SAVE] = () => {
      settings = {
        ...OFFERED,
        version: 3,
        staffName: "Pak Eko",
        fees: [{ id: "all", name: "All", amountIdr: 5000 }],
      };

      return refused(409, "DELIVERY_CHANGED");
    };

    await press("Save");
    await settle();

    expect(shows("The settings were not saved")).toBe(true);
    expect(shows(/^Pak Eko saved other settings/)).toBe(true);
    expect(button("Save").getAttribute("aria-disabled")).toBe("true");
    // What was typed stays until the owner has seen it.
    expect(fields("Rupiah")[1]?.value).toBe("12.000");

    await press("Show the new settings");
    expect(fields("Name").map(({ value }) => value)).toEqual(["All"]);
  });

  it("repeats the same change after a lost reply", async () => {
    settings = OFFERED;
    await open();
    fill("Rupiah", 1, "12.000");
    api.on[SAVE] = "no reply";
    await press("Save");
    await settle();

    expect(shows("Outcome unknown")).toBe(true);
    expect(button("Save").getAttribute("aria-disabled")).toBe("true");

    api.on[SAVE] = ok({
      ...OFFERED,
      version: 3,
      fees: [OFFERED.fees[0], { id: "new", name: "Far", amountIdr: 12_000 }],
    });

    await press("Check again");
    expect(shows("Settings saved")).toBe(true);
    expect(new Set(api.sent.map(({ actionId }) => actionId)).size).toBe(1);
  });

  it("can't be saved while disconnected", async () => {
    settings = OFFERED;
    await open();
    act(() => onlineManager.setOnline(false));
    expect(button("Save").getAttribute("aria-disabled")).toBe("true");
  });
});
