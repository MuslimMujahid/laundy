import { act, fireEvent, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  ok,
  refused,
  shopSession,
  createFakeApi,
} from "@/lib/testing/fake-api";
import { renderPage } from "@/lib/testing/render-page";
import { ShopLayout } from "./shop-layout";

const MINUTE_MS = 60_000;
const ACTIVITY = "POST /shop-session/activity";
const SIGN_OUT = "POST /api/auth/sign-out";
const STORAGE_KEY = "laundy:last-input";
const WARNING = "You will be signed out in a minute";

const api = createFakeApi();
let replace: ReturnType<typeof vi.fn<(url: string) => void>>;

beforeEach(() => {
  replace = vi.fn<(url: string) => void>();
  vi.stubGlobal("location", { ...window.location, replace });
  localStorage.clear();
  // Requests to the fake backend need no timers, but `settle` does.
  vi.useFakeTimers({ shouldAdvanceTime: true, advanceTimeDelta: 1 });
  api.on["GET /shop-session"] = ok(shopSession());
  api.on[ACTIVITY] = { status: 204 };
  api.on[SIGN_OUT] = { status: 200, body: {} };
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const openPage = () =>
  renderPage(() => <ShopLayout>{() => <p>Ibu Sari</p>}</ShopLayout>);

const pass = (minutes: number) =>
  act(() => vi.advanceTimersByTimeAsync(minutes * MINUTE_MS));

const reports = () => api.count(ACTIVITY);
const isWarning = () => screen.queryByText(WARNING) !== null;

describe("a shop computer that nobody uses", () => {
  it("warns a minute before, then shows nothing any more", async () => {
    await openPage();
    await pass(28.9);
    expect(isWarning()).toBe(false);
    await pass(0.2);
    expect(isWarning()).toBe(true);
    screen.getByText("Ibu Sari");
    await pass(1);
    expect(document.body.textContent).toBe("Signed out.");
    expect(replace).toHaveBeenCalledWith("/sign-in?reason=idle");
    expect(api.count(SIGN_OUT)).toBe(1);
  });

  it("isn't kept going by requests that nobody asked for", async () => {
    const queryClient = await openPage();

    for (let round = 0; round < 6; round += 1) {
      await pass(4.8);
      await act(() => queryClient.invalidateQueries());
    }

    expect(reports()).toBe(1);
    await pass(1.3);
    expect(document.body.textContent).toBe("Signed out.");
  });

  it("notices it at the first input after a long sleep", async () => {
    await openPage();
    vi.setSystemTime(Date.now() + 40 * MINUTE_MS);
    fireEvent.keyDown(document.body, { key: "a" });
    await act(() => Promise.resolve());
    expect(document.body.textContent).toBe("Signed out.");
    expect(reports()).toBe(1);
  });
});

describe("input", () => {
  it.each([
    ["a key", () => fireEvent.keyDown(document.body, { key: "a" })],
    ["a click or touch", () => fireEvent.pointerDown(document.body)],
    ["scrolling", () => fireEvent.wheel(document.body)],
  ])("keeps the session going: %s", async (_, use) => {
    await openPage();
    await pass(29.5);
    expect(isWarning()).toBe(true);
    use();
    await pass(0.1);
    expect(isWarning()).toBe(false);
    expect(reports()).toBe(2);
    await pass(28.7);
    expect(isWarning()).toBe(false);
    screen.getByText("Ibu Sari");
    await pass(1.5);
    expect(document.body.textContent).toBe("Signed out.");
  });

  it("is reported once a minute at most, and never forgotten", async () => {
    await openPage();
    expect(reports()).toBe(1);

    for (let key = 0; key < 10; key += 1) {
      fireEvent.keyDown(document.body, { key: "a" });
      await pass(0.05);
    }

    expect(reports()).toBe(1);
    await pass(0.6);
    expect(reports()).toBe(2);
    await pass(10);
    expect(reports()).toBe(2);
  });

  it("in another tab counts here too", async () => {
    await openPage();

    // What this tab tells the others.
    expect(Number(localStorage.getItem(STORAGE_KEY))).toBeCloseTo(
      Date.now(),
      -3,
    );

    await pass(29.5);
    expect(isWarning()).toBe(true);
    localStorage.setItem(STORAGE_KEY, String(Date.now()));
    await pass(0.1);
    expect(isWarning()).toBe(false);
    await pass(5);
    screen.getByText("Ibu Sari");
  });

  it("is reported when a page is opened, unless one just was", async () => {
    localStorage.setItem(STORAGE_KEY, String(Date.now() - 20 * 1000));
    await openPage();
    expect(reports()).toBe(0);
    await pass(1);
    expect(reports()).toBe(1);
  });

  it("still counts after the clock was set back", async () => {
    await openPage();
    await pass(2);
    vi.setSystemTime(Date.now() - 90 * MINUTE_MS);

    for (let round = 0; round < 4; round += 1) {
      await pass(9);
      fireEvent.keyDown(document.body, { key: "a" });
      await pass(0.1);
    }

    // One for the page, one for the new time, and one for each key.
    expect(reports()).toBe(6);
    screen.getByText("Ibu Sari");
    await pass(30.1);
    expect(document.body.textContent).toBe("Signed out.");
  });

  it("ignores a time that is still to come", async () => {
    localStorage.setItem(STORAGE_KEY, String(Date.now() + 90 * MINUTE_MS));
    await openPage();
    expect(reports()).toBe(1);
    await pass(30.1);
    expect(document.body.textContent).toBe("Signed out.");
  });
});

it("leaves when the server has ended the session already", async () => {
  await openPage();
  api.on[ACTIVITY] = refused(401);
  await pass(2);
  fireEvent.keyDown(document.body, { key: "a" });
  await pass(0.1);
  expect(document.body.textContent).toBe("Signed out.");
  expect(replace).toHaveBeenCalledWith("/sign-in");
});

it("shows nothing any more once the computer was removed", async () => {
  await openPage();
  await pass(1.2);
  screen.getByText("Ibu Sari");
  api.on["GET /shop-session"] = refused(403, "COMPUTER_NOT_REGISTERED");
  api.on[ACTIVITY] = refused(403);
  fireEvent.keyDown(document.body, { key: "a" });
  // Long before the page asks for its session again by itself.
  await pass(0.1);
  expect(document.body.textContent).not.toContain("Ibu Sari");
  screen.getByText("This isn't a computer of the shop");
});

it("stays when only a request was refused", async () => {
  await openPage();
  api.on[ACTIVITY] = refused(403);
  await pass(0.5);
  fireEvent.keyDown(document.body, { key: "a" });
  await pass(0.6);
  screen.getByText("Ibu Sari");
  expect(api.count("GET /shop-session")).toBeLessThan(5);
});

it("stays when a report gets lost", async () => {
  api.on[ACTIVITY] = "no reply";
  await openPage();
  await pass(1);
  screen.getByText("Ibu Sari");
});

it("doesn't apply to an owner elsewhere", async () => {
  api.on["GET /shop-session"] = ok(
    shopSession({ context: "remote", computerName: null, idleMinutes: null }),
  );

  await openPage();
  fireEvent.keyDown(document.body, { key: "a" });
  await pass(60);
  expect(isWarning()).toBe(false);
  screen.getByText("Ibu Sari");
  expect(reports()).toBe(0);
});

it.each([
  [refused(401), "Signed out."],
  [refused(403, "NOT_A_MEMBER"), "No shop access"],
])("notices within a minute that access ended: %j", async (answer, text) => {
  api.on["GET /shop-session"] = ok(
    shopSession({ context: "remote", computerName: null, idleMinutes: null }),
  );

  await openPage();
  api.on["GET /shop-session"] = answer;
  await pass(1.1);
  expect(document.body.textContent).toContain(text);
  expect(document.body.textContent).not.toContain("Ibu Sari");
});
