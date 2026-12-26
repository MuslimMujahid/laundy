import { focusManager, onlineManager } from "@tanstack/react-query";
import { act, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { ShopDetails } from "@/lib/services/api/shop-details/shop-details.api";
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
import { ShopDetailsPage } from "./shop-details";

const GET = "GET /shop-details";
const POST = "POST /shop-details";

const nothing: ShopDetails = {
  version: 0,
  address: null,
  phone: null,
  terms: null,
  setAt: null,
  staffName: null,
};

const filledIn: ShopDetails = {
  version: 3,
  address: "Jl. Melati No. 5\nSleman",
  phone: "0812 0000 0099",
  terms: "Ambil dalam 30 hari.",
  setAt: "2026-12-25T07:00:00.000Z",
  staffName: "Ratna",
};

/** What another owner saves meanwhile. */
const others: ShopDetails = {
  ...filledIn,
  version: 4,
  address: "Jl. Mawar 1",
  staffName: "Pak Hadi",
};

const api = createFakeApi();

/** Answers a save like the backend. */
const save = (body: Record<string, unknown>) =>
  ok({
    address: body.address,
    phone: body.phone,
    terms: body.terms,
    version: Number(body.expectedVersion) + 1,
    setAt: "2026-12-25T08:00:00.000Z",
    staffName: "Ratna",
  });

beforeEach(() => {
  api.on[GET] = ok(nothing);
  api.on[POST] = save;
});

afterEach(() => {
  act(() => onlineManager.setOnline(true));
  focusManager.setFocused(undefined);
});

async function open(details: ShopDetails = nothing) {
  api.on[GET] = ok(details);
  await renderPage(() => <ShopDetailsPage session={shopSession()} />);
}

const example = () => screen.getByRole("article").textContent ?? "";

const errorAt = (label: string) =>
  (field(label).getAttribute("aria-describedby") ?? "")
    .split(" ")
    .map((id) => document.getElementById(id))
    .filter((element) => element?.getAttribute("role") === "alert")
    .map((element) => element?.textContent)
    .join();

async function returnToTab() {
  act(() => {
    focusManager.setFocused(false);
    focusManager.setFocused(true);
  });

  await settle();
}

describe("the shop details", () => {
  it("019 A10: are on the example before they are saved", async () => {
    await open();
    expect(example()).toMatch(/^Shop ANota laundry/);
    expect(example()).not.toMatch(/Telp|Ketentuan/);

    type("Address", " Jl.  Melati 5 \n\n\n\n Sleman ");
    type("Phone number", "0812 0000 0099");
    type("Terms", "Ambil dalam 30 hari.");

    expect(example()).toMatch(
      /^Shop AJl\. Melati 5\n\nSlemanTelp\. 0812 0000 0099Nota laundry/,
    );

    expect(example()).toContain("KetentuanAmbil dalam 30 hari.");
    expect(api.sent).toEqual([]);
  });

  it("are saved as they are on the example, with who set them", async () => {
    await open();
    type("Address", " Jl.  Melati 5 \nSleman ");
    await press("Save");

    expect(api.sent).toMatchObject([
      {
        membershipId: "ratna",
        expectedVersion: 0,
        address: "Jl. Melati 5\nSleman",
        phone: null,
        terms: null,
      },
    ]);

    screen.getByText("Saved");
    screen.getByText("Set by Ratna, 25 December 2026, 15:00.");
    expect(field("Address").value).toBe("Jl. Melati 5\nSleman");
  });

  it("can be changed twice in a row, and emptied", async () => {
    await open(filledIn);
    type("Phone number", "0813 0000 0001");
    await press("Save");
    type("Phone number", "");

    // The result of the first save no longer describes what is on the page.
    expect(screen.queryByText("Saved")).toBeNull();
    await press("Save");

    expect(api.sent).toMatchObject([
      { expectedVersion: 3, phone: "0813 0000 0001" },
      { expectedVersion: 4, phone: null, terms: "Ambil dalam 30 hari." },
    ]);

    screen.getByText("Saved");
  });

  it("aren't sent when nothing is different", async () => {
    await open(filledIn);
    type("Terms", " Ambil dalam  30 hari. ");
    await press("Save");
    screen.getByText("Nothing is different yet.");
    expect(api.sent).toEqual([]);

    type("Terms", "Ambil dalam 60 hari.");
    expect(screen.queryByText("Nothing is different yet.")).toBeNull();
  });

  it.each([
    ["Address", "x".repeat(201), /at most 200 characters. Now it has 201/],
    ["Address", "a\nb\nc\nd\ne", /at most 4 lines. Now it has 5/],
    ["Phone number", "WhatsApp", /Enter a phone number/],
    ["Phone number", "1".repeat(61), /at most 60 characters/],
    ["Terms", "x".repeat(1001), /at most 1,000 characters. Now it has 1,001/],
    ["Terms", Array(21).fill("x").join("\n"), /at most 20 lines/],
  ])("019 A11: %s says what is wrong with it", async (label, value, error) => {
    await open();
    type(label, value);
    await press("Save");
    expect(errorAt(label)).toMatch(error);
    expect(api.sent).toEqual([]);

    type(label, "0812 0000 0099");
    await press("Save");
    expect(errorAt(label)).toBe("");
    expect(api.sent).toHaveLength(1);
  });

  it("019 A12: are sent again with the same ID after a lost reply", async () => {
    await open();
    type("Address", "Jl. Melati 5");
    api.on[POST] = "no reply";
    await press("Save");
    screen.getByText("Outcome unknown");
    expect(button("Save").ariaDisabled).toBe("true");

    // The save did arrive. A refresh with it isn't someone else's change.
    api.on[GET] = ok({ ...nothing, version: 1, address: "Jl. Melati 5" });
    await returnToTab();
    expect(screen.queryByText("These texts have changed")).toBeNull();

    api.on[POST] = save;
    await press("Check again");
    screen.getByText("Saved");
    expect(api.sent).toHaveLength(2);
    expect(api.sent[1]).toEqual(api.sent[0]);
    expect(field("Address").value).toBe("Jl. Melati 5");
  });

  it("say why they were refused, and keep what was typed", async () => {
    await open();
    type("Address", "Jl. Melati 5");
    api.on[POST] = refused(403, "FORBIDDEN");
    await press("Save");
    screen.getByText("The texts were not saved");
    expect(field("Address").value).toBe("Jl. Melati 5");
  });

  it("can't be saved without a connection", async () => {
    await open();
    type("Address", "Jl. Melati 5");
    act(() => onlineManager.setOnline(false));
    screen.getByText("This may be out of date");
    await press("Save");
    expect(api.sent).toEqual([]);
  });

  it("say so when they can't be loaded, and can be tried again", async () => {
    api.on[GET] = "no reply";
    await renderPage(() => <ShopDetailsPage session={shopSession()} />);
    screen.getByText("Couldn't load the shop details");
    api.on[GET] = ok(filledIn);
    await press("Try again");
    expect(field("Phone number").value).toBe("0812 0000 0099");
  });
});

describe("019 A13: when another owner was first", () => {
  async function loseTheRace() {
    await open(filledIn);
    type("Phone number", "0813 0000 0001");
    api.on[POST] = refused(409, "DETAILS_CHANGED");
    api.on[GET] = ok(others);
    await press("Save");
    api.on[POST] = save;
    screen.getByText(/Pak Hadi saved other texts/);
    expect(field("Phone number").value).toBe("0813 0000 0001");
    expect(button("Save").ariaDisabled).toBe("true");
    await press("Save");
    expect(api.sent).toHaveLength(1);
  }

  it("what was typed can replace theirs", async () => {
    await loseTheRace();
    await press("Keep what I typed");
    await press("Save");

    expect(api.sent[1]).toMatchObject({
      expectedVersion: 4,
      address: "Jl. Melati No. 5\nSleman",
      phone: "0813 0000 0001",
    });
  });

  it("theirs can replace what was typed", async () => {
    await loseTheRace();
    await press("Show the new texts");
    expect(field("Address").value).toBe("Jl. Mawar 1");
    expect(field("Phone number").value).toBe("0812 0000 0099");
  });

  it("the owner chooses only after a lost reply has been checked", async () => {
    await open(filledIn);
    type("Phone number", "0813 0000 0001");
    api.on[POST] = "no reply";
    await press("Save");

    // Mine arrived as version 4, and theirs replaced it.
    const theirs = { ...others, version: 5 };

    api.on[GET] = ok(theirs);
    await returnToTab();
    expect(screen.queryByText("These texts have changed")).toBeNull();
    expect(field("Phone number").value).toBe("0813 0000 0001");

    api.on[POST] = ok(theirs);
    await press("Check again");
    screen.getByText("Your texts were saved, but no longer count");
    await press("Show the new texts");
    expect(field("Address").value).toBe("Jl. Mawar 1");
  });

  it("theirs simply appear if nothing was typed", async () => {
    await open(filledIn);
    api.on[GET] = ok(others);
    await returnToTab();
    expect(field("Address").value).toBe("Jl. Mawar 1");
    expect(screen.queryByText("These texts have changed")).toBeNull();
  });
});
