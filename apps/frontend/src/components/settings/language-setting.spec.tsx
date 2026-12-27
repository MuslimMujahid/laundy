import { focusManager } from "@tanstack/react-query";
import { act, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SignIn } from "@/components/account/sign-in";
import { FrontDoor } from "@/components/brand/front-door";
import { ShopLayout } from "@/components/shop/shop-layout";
import { ShopSettings } from "@/components/shop-details/shop-settings";
import { getLanguage, showLanguage, type Language } from "@/lib/i18n";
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

const SESSION = "GET /shop-session";
const CHOOSE = "PUT /shop-language";

const api = createFakeApi();

const sessionIn = (language: Language) => {
  const session = shopSession({ idleMinutes: null });

  return ok({ ...session, shop: { ...session.shop, language } });
};

beforeEach(() => {
  showLanguage("en");
  api.on[SESSION] = sessionIn("en");
  api.on[CHOOSE] = { status: 204 };

  api.on["GET /shop-details"] = ok({
    version: 1,
    address: null,
    phone: null,
    terms: "Ambil dalam 30 hari.",
    setAt: "2026-12-25T07:00:00.000Z",
    staffName: "Ratna",
  });
});

afterEach(() => {
  showLanguage("en");
  focusManager.setFocused(undefined);
  vi.restoreAllMocks();
});

const openSettings = () =>
  renderPage(() => (
    <ShopLayout>{(session) => <ShopSettings session={session} />}</ShopLayout>
  ));

const isOn = (language: string) =>
  button(language).getAttribute("aria-pressed") === "true";

const nota = () => screen.getByRole("article").textContent ?? "";

async function returnToTab() {
  act(() => {
    focusManager.setFocused(false);
    focusManager.setFocused(true);
  });

  await settle();
}

describe("the language of the shop", () => {
  it("028 A5: changes the whole page at once, and keeps what was typed", async () => {
    await openSettings();
    type("Address", "Jl. Melati 5");
    expect(isOn("English")).toBe(true);
    expect(nota()).toContain("Laundry ticket");
    await press("Indonesia");

    expect(api.sent).toEqual([
      { url: "/shop-language", membershipId: "ratna", language: "id" },
    ]);

    expect(isOn("Indonesia")).toBe(true);
    expect(document.activeElement).toBe(button("Indonesia"));
    expect(button("Keluar")).toBeTruthy();
    expect(field("Alamat").value).toBe("Jl. Melati 5");
    expect(nota()).toContain("Nota laundry");
    // The owner's own words.
    expect(nota()).toContain("KetentuanAmbil dalam 30 hari.");
  });

  it("is the one of the shop from the start, whatever this browser had", async () => {
    api.on[SESSION] = sessionIn("id");
    await openSettings();
    expect(isOn("Indonesia")).toBe(true);
    expect(button("Keluar")).toBeTruthy();
    // For the sign-in page, before anyone is known.
    expect(document.cookie).toContain("laundy_language=id");
  });

  it("028 A7: changes a page that is open elsewhere, and keeps what was typed", async () => {
    await openSettings();
    type("Address", "Jl. Melati 5");
    api.on[SESSION] = sessionIn("id");
    await returnToTab();
    expect(isOn("Indonesia")).toBe(true);
    expect(field("Alamat").value).toBe("Jl. Melati 5");
    expect(api.sent).toEqual([]);
  });

  it("does nothing when it is on already", async () => {
    await openSettings();
    await press("English");
    expect(api.sent).toEqual([]);
  });

  it.each([
    [
      "no answer comes",
      "no reply" as const,
      "The language may not have changed",
    ],
    ["the server refuses", refused(409), "The language wasn't changed"],
  ])("028 A6: stays as it was when %s", async (_, reply, failure) => {
    api.on[CHOOSE] = reply;
    await openSettings();
    await press("Indonesia");

    within(screen.getByRole("group", { name: "Language" })).getByText(failure);
    expect(getLanguage()).toBe("en");

    api.on[CHOOSE] = { status: 204 };
    await press("Indonesia");
    expect(screen.queryByRole("alert")).toBeNull();
    expect(getLanguage()).toBe("id");
  });

  it("028 A6: finds out by itself that only the reply was lost", async () => {
    api.on[CHOOSE] = "no reply";
    await openSettings();
    api.on[SESSION] = sessionIn("id");
    await press("Indonesia");
    expect(getLanguage()).toBe("id");
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("can't be chosen twice at once", async () => {
    let answer = () => {};

    api.on[CHOOSE] = () =>
      new Promise((resolve) => {
        answer = () => resolve({ status: 204 });
      });

    await openSettings();
    await press("Indonesia");
    await press("Indonesia");
    expect(api.sent).toHaveLength(1);
    answer();
    await settle();
    expect(getLanguage()).toBe("id");
  });
});

it("028 A8: is on the sign-in page too, without a choice", async () => {
  showLanguage("id");

  await renderPage(() => (
    <FrontDoor>
      <SignIn wasIdle={false} onSignedIn={() => undefined} />
    </FrontDoor>
  ));

  expect(button("Masuk")).toBeTruthy();
  expect(screen.queryByRole("button", { name: "English" })).toBeNull();
});
