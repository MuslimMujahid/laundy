import { onlineManager } from "@tanstack/react-query";
import { act, fireEvent, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { OwnedPromo } from "@/lib/services/api/promos/promos.api";
import { createFakeApi, ok, refused } from "@/lib/testing/fake-api";
import { promoOf } from "@/lib/testing/promos";
import {
  button,
  field,
  press,
  renderPage,
  type,
} from "@/lib/testing/render-page";
import { stopClock } from "@/lib/testing/ticket-page";
import { Promos } from "./promos";

const LIST = "GET /promos";
const CREATE = "POST /promos";
const END = "POST /promos/january/end";

const owned = (changes: Partial<OwnedPromo> = {}): OwnedPromo => ({
  ...promoOf({ percent: 10 }),
  createdAt: "2026-12-24T02:30:00.000Z",
  createdBy: "Bu Ratna",
  endedAt: null,
  endedBy: null,
  state: "running",
  ...changes,
});

const ENDED = {
  endedAt: "2026-12-25T07:30:00.000Z",
  endedBy: "Pak Eko",
  state: "over",
} as const;

const api = createFakeApi();
let promos: OwnedPromo[];

// 14:30 on 25 December at the shop.
stopClock();

beforeEach(() => {
  promos = [owned()];
  api.on[LIST] = () => ok(promos);

  api.on["GET /rates"] = ok({
    version: 1,
    setAt: null,
    staffName: null,
    services: [
      { serviceId: "wash", label: "Washing", unit: "kg", amountIdr: 7000 },
      {
        serviceId: "bed",
        label: "Bed Cover",
        unit: "piece",
        amountIdr: 25_000,
      },
    ],
  });

  api.on[CREATE] = ({ name }) => {
    const saved = owned({ id: "new", name: name as string });

    promos = [saved, ...promos.filter(({ id }) => id !== "new")];

    return ok(saved);
  };

  api.on[END] = () => {
    promos = promos.map((promo) => ({ ...promo, ...ENDED }));

    return ok(promos[0]);
  };
});

afterEach(() => act(() => onlineManager.setOnline(true)));

const open = () =>
  renderPage(() => <Promos membershipId="ratna" timeZone="Asia/Jakarta" />);

const item = (name: string) => screen.getByRole("listitem", { name });

const choose = (name: string) =>
  fireEvent.click(screen.getByRole("radio", { name }));

const errors = () =>
  screen.queryAllByRole("alert").map(({ textContent }) => textContent);

describe("024 A13: the owner's promos", () => {
  it("lists them, with those that are over apart", async () => {
    promos = [
      owned(),
      owned({
        id: "soon",
        name: "Soon",
        firstDay: "2027-01-01",
        state: "planned",
      }),
      owned({ id: "old", name: "Old", ...ENDED }),
    ];

    await open();

    expect(item("Promo Januari").textContent).toBe(
      "Promo Januari, running10% off the whole orderEvery day, until you end it. Made by Bu Ratna, 24 December 2026, 09:30End",
    );

    expect(item("Soon").textContent).toContain("not started yet");

    const over = within(
      screen.getByRole("list", { name: "Promos that are over" }),
    );

    expect(over.getByRole("listitem").textContent).toContain(
      "Ended by Pak Eko, 25 December 2026, 14:30",
    );

    expect(over.queryByRole("button")).toBeNull();
  });

  it("creates one", async () => {
    promos = [];
    await open();
    screen.getByText(/There is no promo now/);
    await press("New promo");
    expect(document.activeElement).toBe(field("Name"));

    type("Name", " Bed week ");
    choose("An amount in rupiah");
    type("Amount in rupiah, once for each order", "5.000");
    choose("Only some services");
    fireEvent.click(screen.getByRole("checkbox", { name: "Bed Cover" }));
    type("Lowest amount in rupiah (optional)", "50,000");
    type("First day (optional)", "2026-12-25");
    type("Last day (optional)", "2026-12-31");
    await press("Create the promo");

    expect(api.sent).toEqual([
      {
        url: "/promos",
        actionId: expect.any(String) as string,
        membershipId: "ratna",
        name: "Bed week",
        amountIdr: 5000,
        minimumIdr: 50_000,
        serviceIds: ["bed"],
        firstDay: "2026-12-25",
        lastDay: "2026-12-31",
      },
    ]);

    screen.getByText("Bed week was created");
    item("Bed week");
    expect(screen.queryByRole("form", { name: "New promo" })).toBeNull();
    button("New promo");
  });

  it("creates one for the whole order, without the rest", async () => {
    await open();
    await press("New promo");
    type("Name", "Opening");
    choose("A percentage");
    type("Percentage", "15");
    choose("The whole order");
    await press("Create the promo");

    expect(api.sent[0]).toEqual({
      url: "/promos",
      actionId: expect.any(String) as string,
      membershipId: "ratna",
      name: "Opening",
      percent: 15,
      serviceIds: [],
    });
  });

  it("puts every mistake beside its field", async () => {
    await open();
    await press("New promo");
    type("Last day (optional)", "2026-12-24");
    type("Lowest amount in rupiah (optional)", "12.5");
    await press("Create the promo");

    expect(errors()).toEqual([
      "Give the promo a name",
      "Choose one",
      "Choose one",
      "Enter whole rupiah, or leave it empty",
      "This day has already passed",
    ]);

    choose("A percentage");
    type("Percentage", "101");
    choose("Only some services");
    type("Lowest amount in rupiah (optional)", "");
    type("First day (optional)", "2027-01-02");
    type("Last day (optional)", "2027-01-01");
    type("Name", "Opening");
    await press("Create the promo");

    expect(errors()).toEqual([
      "Enter a whole number from 1 to 100",
      "Choose at least one service",
      "This is before the first day",
    ]);

    type("Percentage", "100");
    choose("The whole order");
    type("First day (optional)", "2027-01-01");
    await press("Create the promo");
    expect(api.sent).toHaveLength(1);
  });

  it("keeps what was filled in when the server refuses it", async () => {
    api.on[CREATE] = refused(400);
    await open();
    await press("New promo");
    type("Name", "Promo Januari");
    choose("A percentage");
    type("Percentage", "10");
    choose("The whole order");
    await press("Create the promo");
    screen.getByText("Nothing was changed");
    expect(field("Name").value).toBe("Promo Januari");
  });

  it("asks before it ends one", async () => {
    await open();
    await press("End Promo Januari");
    screen.getByText(/keep their discount/);
    await press("Cancel");
    expect(api.sent).toEqual([]);

    await press("End Promo Januari");
    await press("Yes, end it");

    expect(api.sent).toEqual([
      { url: "/promos/january/end", membershipId: "ratna" },
    ]);

    screen.getByText("Promo Januari has ended");
    screen.getByRole("list", { name: "Promos that are over" });
  });

  it("checks a lost reply with the same request", async () => {
    const create = api.on[CREATE];

    api.on[CREATE] = "no reply";
    await open();
    await press("New promo");
    type("Name", "Opening");
    choose("A percentage");
    type("Percentage", "10");
    choose("The whole order");
    await press("Create the promo");
    screen.getByText("Outcome unknown");
    await press("Create the promo");
    expect(api.sent).toHaveLength(1);

    api.on[CREATE] = create ?? "no reply";
    await press("Check again");
    expect(api.sent[1]).toEqual(api.sent[0]);
    screen.getByText("Opening was created");
  });

  it("sends nothing while disconnected", async () => {
    await open();
    act(() => onlineManager.setOnline(false));
    await press("End Promo Januari");
    await press("Yes, end it");
    screen.getByText(/Disconnected. Nothing can be changed/);
    expect(api.sent).toEqual([]);
  });

  it("can load again", async () => {
    api.on[LIST] = "no reply";
    await open();
    screen.getByText("Couldn't load the promos");
    api.on[LIST] = () => ok(promos);
    await press("Try again");
    item("Promo Januari");
  });
});
