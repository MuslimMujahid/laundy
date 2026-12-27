import { onlineManager } from "@tanstack/react-query";
import { act, fireEvent, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Pickup } from "@/lib/services/api/pickups/pickups.api";
import type { ShopSession } from "@/lib/services/api/shop/shop.api";
import {
  createFakeApi,
  ok,
  refused,
  shopSession,
} from "@/lib/testing/fake-api";
import { pickupOf } from "@/lib/testing/pickups";
import { field, press, renderPage, type } from "@/lib/testing/render-page";
import { settle } from "@/lib/testing/settle";
import { stopClock } from "@/lib/testing/ticket-page";
import { Pickups } from "./pickups";
import { PickupsForCounter } from "./pickups-for-counter";

const LIST = "GET /pickups";
const REQUEST = "POST /pickups";
const SEARCH = "POST /customers/search";

const arrive = (id: string) => `POST /pickups/${id}/arrival`;
const cancel = (id: string) => `POST /pickups/${id}/cancellation`;
const change = (id: string) => `POST /pickups/${id}/changes`;

/** Agreed for 17:00 today. It is 14:30 at the shop. */
const TODAY = pickupOf();

const LATE = pickupOf({
  id: "late",
  reference: "J-0002",
  customerName: "Pak Wayan",
  pickupAt: "2026-12-25T06:00:00.000Z",
});

const TOMORROW = pickupOf({
  id: "tomorrow",
  reference: "J-0003",
  customerName: "Mbak Tini",
  pickupAt: "2026-12-26T03:00:00.000Z",
});

const HERE = pickupOf({
  id: "here",
  reference: "J-0004",
  customerName: "Mas Bayu",
  state: "at_shop",
  pickupAt: "2026-12-25T05:00:00.000Z",
});

const ORDERED = pickupOf({
  id: "ordered",
  reference: "J-0005",
  customerName: "Ibu Nur",
  state: "ordered",
  endedAt: "2026-12-25T07:00:00.000Z",
  ticketReference: "W-0031",
});

const api = createFakeApi();
let pickups: Pickup[];

/** Answers like the backend, which also puts it in the list. */
function saveAs(saved: Pickup) {
  pickups = [...pickups.filter(({ id }) => id !== saved.id), saved];

  return ok(saved);
}

stopClock();

beforeEach(() => {
  pickups = [TODAY];
  api.on[LIST] = () => ok(pickups);
  api.on[SEARCH] = ok([]);
  api.on["GET /shop-session"] = refused(401);
  vi.stubGlobal("print", vi.fn());
});

afterEach(() => {
  act(() => onlineManager.setOnline(true));
  vi.unstubAllGlobals();
});

const open = (shop: Partial<ShopSession["shop"]> = {}) =>
  renderPage(() => (
    <Pickups
      shop={{ ...shopSession().shop, offersPickup: true, ...shop }}
      membershipId="ratna"
    />
  ));

const shows = (text: string | RegExp) => screen.queryAllByText(text).length > 0;

const has = (name: string | RegExp) =>
  screen.queryByRole("button", { name }) !== null;

const choose = (name: string) =>
  fireEvent.click(screen.getByRole("radio", { name }));

const item = (reference: string) =>
  screen.getByRole("listitem", { name: reference });

/** The changes, without what the page looked up. */
const changes = () => api.sent.filter(({ url }) => url !== "/customers/search");

const groups = () =>
  screen
    .getAllByRole("region")
    .filter((region) => region.querySelector(":scope > ul"))
    .map((region) => [
      region.getAttribute("aria-label"),
      ...within(region)
        .getAllByRole("listitem")
        .map((entry) => entry.getAttribute("aria-label")),
    ]);

describe("026 P2: a new request", () => {
  it("says what is missing beside each field", async () => {
    await open();
    await press("New request");
    await press("Save the request");

    for (const missing of [
      "Enter the customer's name",
      "Enter a phone number for the pickup",
      "Enter the address",
      "Enter a date and time",
    ]) {
      expect(shows(missing)).toBe(true);
    }

    expect(changes()).toEqual([]);
  });

  it("is saved, then stands in the list with what comes next", async () => {
    await open();
    await press("New request");
    type("Customer name", " Pak Wayan ");
    type("Phone number", "0812 5555 0002");
    type("Address", " Jl. Melati 5 ");
    choose("Tomorrow 10:00");
    api.on[REQUEST] = () => saveAs(TOMORROW);
    await press("Save the request");

    expect(changes()).toEqual([
      {
        url: "/pickups",
        actionId: expect.any(String) as string,
        membershipId: "ratna",
        customerName: "Pak Wayan",
        customerPhone: "0812 5555 0002",
        address: "Jl. Melati 5",
        pickupAt: "2026-12-26T03:00:00.000Z",
      },
    ]);

    within(item("J-0003")).getByText("J-0003 was saved");
    expect(document.activeElement).toBe(item("J-0003"));
    expect(has("Save the request")).toBe(false);
  });

  it("starts from where the customer was last time", async () => {
    api.on[SEARCH] = ok([
      {
        name: "Bu Dewi",
        phone: "0812 3333 4444",
        whatsappUpdates: false,
        delivery: { address: "Jl. Melati 5", note: "Green gate" },
        lastOrderAt: "2026-12-20T03:00:00.000Z",
      },
    ]);

    await open();
    await press("New request");
    field("Customer name").focus();
    type("Customer name", "dewi");
    await act(() => new Promise((resolve) => setTimeout(resolve, 300)));
    await settle();
    fireEvent.click(screen.getByRole("option", { name: /Bu Dewi/ }));
    await settle();

    expect(field("Phone number").value).toBe("0812 3333 4444");
    expect(field("Address").value).toBe("Jl. Melati 5");
    expect(field("How to find it (optional)").value).toBe("Green gate");
  });

  it("P12: is sent as the same one after a lost reply", async () => {
    await open();
    await press("New request");
    type("Customer name", "Mbak Tini");
    type("Phone number", "0812 5555 0003");
    type("Address", "Jl. Mawar 77");
    choose("Tomorrow 10:00");
    api.on[REQUEST] = "no reply";
    await press("Save the request");

    expect(shows("Outcome unknown")).toBe(true);
    // What was typed stays, but can't be sent as another request.
    expect(field("Address").value).toBe("Jl. Mawar 77");
    await press("Save the request");
    expect(changes()).toHaveLength(1);

    api.on[REQUEST] = () => saveAs(TOMORROW);
    await press("Check again");
    expect(changes()).toHaveLength(2);
    expect(changes()[1]).toEqual(changes()[0]);
    expect(shows("J-0003 was saved")).toBe(true);
  });

  it("P1: is refused once the owner turned it off", async () => {
    await open();
    await press("New request");
    type("Customer name", "Mbak Tini");
    type("Phone number", "0812 5555 0003");
    type("Address", "Jl. Mawar 77");
    choose("Tomorrow 10:00");
    api.on[REQUEST] = refused(409, "DELIVERY_CHANGED");
    await press("Save the request");

    expect(shows("Nothing was changed")).toBe(true);
    expect(shows("The shop doesn't offer home pickup any more.")).toBe(true);
  });
});

describe("026 P10: the list", () => {
  it("puts what needs someone first", async () => {
    pickups = [HERE, LATE, TODAY, TOMORROW, ORDERED];
    await open();

    expect(groups()).toEqual([
      ["At the shop, not weighed yet", "J-0004"],
      ["Should have been fetched", "J-0002"],
      ["Later today", "J-0001"],
      ["From tomorrow", "J-0003"],
      ["Ended today", "J-0005"],
    ]);

    expect(item("J-0002").textContent).toContain("now late");
    // Nobody has to fetch it any more.
    expect(item("J-0004").textContent).not.toContain("late");
  });

  it("only leads to the order once it is one", async () => {
    pickups = [ORDERED];
    await open();
    const ended = within(item("J-0005"));

    ended.getByRole("link", { name: "W-0031" });
    expect(ended.queryAllByRole("button")).toEqual([]);
  });

  it("says that nobody waits", async () => {
    pickups = [];
    await open();
    expect(shows("Nobody waits for a home pickup.")).toBe(true);
  });

  it("P1: still finishes what was open when it was turned off", async () => {
    await open({ offersPickup: false, hasOpenPickups: true });
    expect(has("New request")).toBe(false);
    expect(shows(/^The shop doesn't take new requests any more/)).toBe(true);
    expect(has("The bag is here, J-0001")).toBe(true);
  });

  it("can be read, but not changed, without a connection", async () => {
    await open();
    act(() => onlineManager.setOnline(false));
    await press("The bag is here, J-0001");
    expect(changes()).toEqual([]);
    expect(shows(/^Disconnected\. Nothing can be changed/)).toBe(true);
    expect(item("J-0001").textContent).toContain("Jl. Kenanga 12");
  });

  it("is hidden once the server refuses it", async () => {
    const client = await open();

    api.on[LIST] = refused(403);
    await act(() => client.refetchQueries({ queryKey: ["pickups"] }));
    await settle();
    expect(document.body.textContent).not.toContain("Kenanga");
    expect(shows("Couldn't load the home pickups")).toBe(true);
  });
});

describe("026 P3, P4: what happens to a request", () => {
  it("is received, then can be weighed", async () => {
    await open();

    api.on[arrive("pickup-1")] = () =>
      saveAs({ ...TODAY, state: "at_shop", revision: 2 });

    await press("The bag is here, J-0001");

    expect(changes()).toEqual([
      {
        url: "/pickups/pickup-1/arrival",
        actionId: expect.any(String) as string,
        membershipId: "ratna",
        expectedRevision: 1,
      },
    ]);

    expect(groups()).toEqual([["At the shop, not weighed yet", "J-0001"]]);

    expect(
      screen
        .getByRole("link", { name: "Weigh and make the order, J-0001" })
        .getAttribute("href"),
    ).toBe("/pickups/pickup-1");
  });

  it("only sends a change that is one", async () => {
    await open();
    await press("Change, J-0001");
    expect(field("Address").value).toBe("Jl. Kenanga 12");
    await press("Save the change");
    expect(shows(/^Nothing is different yet/)).toBe(true);
    expect(changes()).toEqual([]);

    type("Address", "Jl. Kenanga 14");

    api.on[change("pickup-1")] = () =>
      saveAs({ ...TODAY, address: "Jl. Kenanga 14", revision: 2 });

    await press("Save the change");

    expect(changes()[0]).toMatchObject({
      expectedRevision: 1,
      address: "Jl. Kenanga 14",
      note: "Green gate",
      pickupAt: TODAY.pickupAt,
    });

    expect(shows("J-0001 was changed")).toBe(true);
    expect(item("J-0001").textContent).toContain("Jl. Kenanga 14");
  });

  it("is cancelled with a reason", async () => {
    await open();
    await press("Cancel, J-0001");
    await press("Yes, cancel J-0001");
    expect(shows("Enter why nothing is fetched")).toBe(true);
    expect(changes()).toEqual([]);

    type("Why is it being cancelled?", "They are away");

    api.on[cancel("pickup-1")] = () =>
      saveAs({
        ...TODAY,
        state: "cancelled",
        revision: 2,
        endedAt: "2026-12-25T07:30:00.000Z",
        changes: [
          {
            ...TODAY.changes[0]!,
            actionId: "cancelled",
            kind: "cancelled",
            terms: null,
            reason: "They are away",
          },
        ],
      });

    await press("Yes, cancel J-0001");
    expect(changes()[0]).toMatchObject({ reason: "They are away" });
    expect(groups()).toEqual([["Ended today", "J-0001"]]);
    expect(shows("Cancelled: They are away")).toBe(true);
  });

  it("isn't changed over what a colleague did", async () => {
    await open();

    api.on[arrive("pickup-1")] = () => {
      pickups = [{ ...TODAY, address: "Jl. Baru 1", revision: 2 }];

      return refused(409, "PICKUP_CHANGED");
    };

    await press("The bag is here, J-0001");
    await settle();

    expect(
      shows("Someone else changed this request first. Look at it again."),
    ).toBe(true);

    expect(item("J-0001").textContent).toContain("Jl. Baru 1");
  });

  it("asks to start again if it changed under an open form", async () => {
    const client = await open();

    await press("Change, J-0001");
    type("Address", "Jl. Kenanga 14");
    pickups = [{ ...TODAY, customerPhone: "0812 0000 0000", revision: 2 }];
    await act(() => client.refetchQueries({ queryKey: ["pickups"] }));
    await settle();

    expect(shows(/^This request was changed after you opened this/)).toBe(true);
    await press("Save the change");
    expect(changes()).toEqual([]);
  });
});

describe("the slip of a request", () => {
  const ONE = "GET /pickups/pickup-1";

  it("has the number for the bag and where to go", async () => {
    await open();
    // A colleague has just corrected it.
    api.on[ONE] = ok({ ...TODAY, address: "Jl. Kenanga 14", revision: 2 });
    let paper = "";

    vi.stubGlobal("print", () => {
      paper = screen.getByRole("article").textContent ?? "";
    });

    await press("Print the slip, J-0001");

    expect(paper).toBe(
      "Shop APickup slipJ-0001Ibu Sari0812 3333 4444Jl. Kenanga 14Green gatePickup on Fri 25 Dec 17:00Attach this to the bag. It is weighed at the shop.",
    );
  });

  it.each([
    ["the server doesn't answer", "no reply", /didn't confirm/],
    [
      "it is over",
      ok({ ...TODAY, state: "cancelled", endedAt: TODAY.pickupAt }),
      /This request is over by now/,
    ],
  ] as const)("isn't printed when %s", async (_, reply, reason) => {
    await open();
    api.on[ONE] = reply;
    await press("Print the slip, J-0001");
    expect(window.print).not.toHaveBeenCalled();
    expect(shows(reason)).toBe(true);
  });
});

describe("026 P9: who gets to see it", () => {
  const openAs = (changesOfSession: Partial<ShopSession>) => {
    api.on["GET /shop-session"] = ok(shopSession(changesOfSession));
    api.on["GET /shop-details"] = refused(403);

    return renderPage(() => (
      <PickupsForCounter>{() => <p>The addresses</p>}</PickupsForCounter>
    ));
  };

  const shop = (changesOfShop: Partial<ShopSession["shop"]> = {}) => ({
    ...shopSession().shop,
    offersPickup: true,
    ...changesOfShop,
  });

  it.each<[string, Partial<ShopSession>]>([
    [
      "Home pickups can only be opened at the shop.",
      { context: "remote", roles: ["owner", "counter"], shop: shop() },
    ],
    [
      "Home pickups are for counter staff.",
      { roles: ["processing"], shop: shop() },
    ],
    ["Home pickups are for counter staff.", { roles: ["owner"], shop: shop() }],
    [
      "This shop doesn't fetch laundry from customers. An owner can turn it on under Settings.",
      { roles: ["counter"], shop: shop({ offersPickup: false }) },
    ],
    [
      "This shop doesn't fetch laundry from customers. An owner can turn it on under Settings.",
      { roles: ["counter"], shop: shop({ operatingMode: "hybrid" }) },
    ],
  ])("says %s", async (reason, session) => {
    await openAs(session);
    await settle();
    expect(shows(reason)).toBe(true);
    expect(shows("The addresses")).toBe(false);
    expect(screen.queryByRole("link", { name: "Pickups" })).toBeNull();
  });

  it.each([
    ["offers it", shop()],
    [
      "still has some open",
      shop({ offersPickup: false, hasOpenPickups: true }),
    ],
  ])("is in the menu of the counter while the shop %s", async (_, offered) => {
    await openAs({ roles: ["counter"], shop: offered });
    await settle();
    expect(shows("The addresses")).toBe(true);
    screen.getByRole("link", { name: "Pickups" });
  });
});
