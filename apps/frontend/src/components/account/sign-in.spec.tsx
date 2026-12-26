import { onlineManager } from "@tanstack/react-query";
import { screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { authRefused, createFakeApi } from "@/lib/testing/fake-api";
import {
  button,
  field,
  press,
  renderPage,
  type,
} from "@/lib/testing/render-page";
import { SignIn } from "./sign-in";

const PASSWORD = "POST /api/auth/sign-in/email";
const CODE = "POST /api/auth/two-factor/verify-totp";
const RECOVERY = "POST /api/auth/two-factor/verify-backup-code";

const api = createFakeApi();
let onSignedIn: ReturnType<typeof vi.fn<() => void>>;

beforeEach(() => {
  onSignedIn = vi.fn<() => void>();
  api.on[PASSWORD] = { status: 200, body: { twoFactorRedirect: true } };
  api.on[CODE] = { status: 200, body: { token: "t" } };
  api.on[RECOVERY] = { status: 200, body: { token: "t" } };
});

const openPage = (wasIdle = false) =>
  renderPage(() => <SignIn wasIdle={wasIdle} onSignedIn={onSignedIn} />);

async function enterPassword() {
  type("Email", "ratna@example.com");
  type("Password", "correct-horse");
  await press("Sign in");
}

async function enterCode(code = "123456") {
  type("Code from your app", code);
  await press("Sign in");
}

it("needs no code from someone without two-step sign-in", async () => {
  api.on[PASSWORD] = { status: 200, body: { token: "t", redirect: false } };
  await openPage();
  await enterPassword();
  expect(onSignedIn).toHaveBeenCalledTimes(1);

  expect(api.sent).toEqual([
    {
      url: "/api/auth/sign-in/email",
      email: "ratna@example.com",
      password: "correct-horse",
    },
  ]);
});

describe("someone with two-step sign-in", () => {
  it("enters a code after the password", async () => {
    await openPage();
    await enterPassword();
    expect(onSignedIn).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(field("Code from your app"));
    expect(field("Code from your app").autocomplete).toBe("one-time-code");
    expect(document.querySelector("input[type=password]")).toBeNull();

    await enterCode(" 123 456 ");

    expect(api.sent[1]).toEqual({
      url: "/api/auth/two-factor/verify-totp",
      code: "123456",
    });

    expect(onSignedIn).toHaveBeenCalledTimes(1);
  });

  it.each(["", "12345", "1234567", "12345a"])(
    "sends no code like %j",
    async (code) => {
      await openPage();
      await enterPassword();
      await enterCode(code);
      screen.getByText("Enter the 6 digits that the app shows");
      expect(api.sent).toHaveLength(1);
    },
  );

  it("can try again after a wrong code", async () => {
    await openPage();
    await enterPassword();
    api.on[CODE] = authRefused(401, "INVALID_CODE");
    await enterCode();

    expect(screen.getByRole("alert").textContent).toContain(
      "This code isn't right",
    );

    api.on[CODE] = { status: 200, body: {} };
    await enterCode("654321");
    expect(onSignedIn).toHaveBeenCalledTimes(1);
  });

  it.each([
    [400, "TOO_MANY_ATTEMPTS_REQUEST_NEW_CODE"],
    [401, "INVALID_TWO_FACTOR_COOKIE"],
  ])("starts with the password again after %i %s", async (status, code) => {
    await openPage();
    await enterPassword();
    api.on[CODE] = authRefused(status, code);
    await enterCode();
    screen.getByText("Sign in again");
    expect(field("Password").value).toBe("");
    expect(document.activeElement).toBe(field("Email"));
  });

  it("says how long the account is locked", async () => {
    await openPage();
    await enterPassword();
    api.on[CODE] = authRefused(429, "ACCOUNT_TEMPORARILY_LOCKED");
    await enterCode();
    screen.getByText(/Wait 15 minutes/);
  });

  it("says when it tries too often", async () => {
    await openPage();
    await enterPassword();
    api.on[CODE] = { status: 429, body: { message: "Too many requests" } };
    await enterCode();
    screen.getByText(/Wait a moment/);
  });

  it("can send the code again when the reply is lost", async () => {
    await openPage();
    await enterPassword();
    api.on[CODE] = "no reply";
    await enterCode();
    screen.getByText(/Check the connection/);
    expect(field("Code from your app").value).toBe("123456");
    // The first one did count, so the server has forgotten the password.
    api.on[CODE] = authRefused(401, "INVALID_TWO_FACTOR_COOKIE");
    await press("Sign in");
    screen.getByText("Sign in again");
  });

  it("can use a recovery code instead", async () => {
    await openPage();
    await enterPassword();
    api.on[CODE] = authRefused(401, "INVALID_CODE");
    await enterCode();
    await press("Use a recovery code");
    expect(document.activeElement).toBe(field("Recovery code"));
    type("Recovery code", " Ab3dE-fGh1j ");
    api.on[RECOVERY] = authRefused(401, "INVALID_BACKUP_CODE");
    await press("Sign in");
    screen.getByText(/or it was used before/);
    api.on[RECOVERY] = { status: 200, body: {} };
    await press("Sign in");

    expect(api.sent.at(-1)).toEqual({
      url: "/api/auth/two-factor/verify-backup-code",
      code: "Ab3dE-fGh1j",
    });

    expect(onSignedIn).toHaveBeenCalledTimes(1);
  });

  it("can start again as someone else", async () => {
    await openPage();
    await enterPassword();
    await press("Start again");
    expect(document.activeElement).toBe(field("Email"));
    expect(field("Email").value).toBe("");
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("sends no code while disconnected", async () => {
    await openPage();
    await enterPassword();
    onlineManager.setOnline(false);
    api.on[CODE] = "no reply";
    await enterCode();
    onlineManager.setOnline(true);
    screen.getByText(/Check the connection/);
    expect(button("Sign in")).toBeTruthy();
    expect(api.count(CODE)).toBe(1);
  });
});

it("says why someone was signed out", async () => {
  await openPage(true);
  screen.getByText("Nobody used this computer for a while.");
});
