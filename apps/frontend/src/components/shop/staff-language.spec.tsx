import { focusManager } from "@tanstack/react-query";
import { act, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SignIn } from "@/components/account/sign-in";
import { FrontDoor } from "@/components/brand/front-door";
import { getLanguage, showLanguage, useLanguage } from "@/lib/i18n";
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
import { ShopLayout } from "./shop-layout";

const SESSION = "GET /shop-session";
const CHOOSE = "PUT /shop-session/language";
const NOT_CHANGED = "The language wasn't changed";

const api = createFakeApi();

const staff = shopSession({
  membershipId: "ada",
  roles: ["counter"],
  idleMinutes: null,
});

beforeEach(() => {
  showLanguage("en");
  api.on[SESSION] = ok(staff);
  api.on[CHOOSE] = { status: 204 };

  // jsdom can't load another page, and reports that on the console.
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

afterEach(() => {
  showLanguage("en");
  focusManager.setFocused(undefined);
  vi.restoreAllMocks();
});

const openShop = () =>
  renderPage(() => (
    <ShopLayout>
      {() => (
        <label>
          Note
          <input />
        </label>
      )}
    </ShopLayout>
  ));

const isOn = (language: string) =>
  button(language).getAttribute("aria-pressed") === "true";

describe("the language of someone who is signed in", () => {
  it("is saved for them, and changes the page where it is", async () => {
    await openShop();
    type("Note", "Half a ticket");
    expect(isOn("English")).toBe(true);
    await press("Indonesia");

    expect(api.sent).toEqual([
      { url: "/shop-session/language", membershipId: "ada", language: "id" },
    ]);

    expect(isOn("Indonesia")).toBe(true);
    expect(button("Keluar")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Sign out" })).toBeNull();
    expect(field("Note").value).toBe("Half a ticket");
    expect(document.activeElement).toBe(button("Indonesia"));
  });

  it("is on from the start, whatever this browser had", async () => {
    api.on[SESSION] = ok({ ...staff, language: "id" });
    await openShop();
    expect(isOn("Indonesia")).toBe(true);
    expect(button("Keluar")).toBeTruthy();
  });

  it("is the one of the browser until they choose", async () => {
    showLanguage("id");
    await openShop();
    expect(isOn("Indonesia")).toBe(true);
    expect(api.sent).toEqual([]);
  });

  it("changes here too after they changed it on another computer", async () => {
    await openShop();
    api.on[SESSION] = ok({ ...staff, language: "id" });

    act(() => {
      focusManager.setFocused(false);
      focusManager.setFocused(true);
    });

    await settle();
    expect(isOn("Indonesia")).toBe(true);
  });

  it("does nothing when it is on already", async () => {
    await openShop();
    await press("English");
    expect(api.sent).toEqual([]);
  });

  it.each([
    ["no answer comes", "no reply" as const],
    ["the server refuses", refused(500)],
  ])("stays as it was when %s", async (_, reply) => {
    api.on[CHOOSE] = reply;
    await openShop();
    await press("Indonesia");

    expect(
      within(screen.getByRole("alert")).getByText(NOT_CHANGED),
    ).toBeTruthy();

    expect(getLanguage()).toBe("en");

    api.on[CHOOSE] = { status: 204 };
    await press("Indonesia");
    expect(screen.queryByRole("alert")).toBeNull();
    expect(getLanguage()).toBe("id");
  });

  it("can't be chosen twice at once", async () => {
    let answer = () => {};

    api.on[CHOOSE] = () =>
      new Promise((resolve) => {
        answer = () => resolve({ status: 204 });
      });

    await openShop();
    await press("Indonesia");
    await press("Indonesia");
    expect(api.sent).toHaveLength(1);
    answer();
    await settle();
    expect(getLanguage()).toBe("id");
  });
});

it("can be chosen before signing in, and keeps what was typed", async () => {
  function Door() {
    useLanguage();

    return (
      <FrontDoor>
        <SignIn wasIdle={false} onSignedIn={() => undefined} />
      </FrontDoor>
    );
  }

  await renderPage(() => <Door />);
  type("Email", "ratna@example.com");
  await press("Indonesia");
  expect(field("Email").value).toBe("ratna@example.com");
  expect(button("Masuk")).toBeTruthy();
  expect(document.cookie).toContain("laundy_language=id");
  // Nobody is signed in yet, so there is nobody to save it for.
  expect(api.sent).toEqual([]);

  await press("Masuk");
  expect(screen.getByText("Isi kata sandi Anda")).toBeTruthy();
  await press("English");
  expect(screen.getByText("Enter your password")).toBeTruthy();
});
