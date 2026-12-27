import { fireEvent, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ShopLayout } from "@/components/shop/shop-layout";
import {
  ok,
  refused,
  shopSession,
  createFakeApi,
} from "@/lib/testing/fake-api";
import {
  button,
  field,
  press,
  renderPage,
  type,
} from "@/lib/testing/render-page";
import { settle } from "@/lib/testing/settle";
import { TwoStep } from "./two-step";

const SECRET = "JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP";

const SHOWN = {
  uri: `otpauth://totp/Laundy:ratna@example.com?secret=${SECRET}&issuer=Laundy`,
  recoveryCodes: ["aaaaa-11111", "bbbbb-22222"],
};

const STATUS = "GET /second-factor";
const SET_UP = "POST /second-factor/set-up";
const CODE = "POST /second-factor/confirm";
const RESET = "POST /staff/ratna/second-factor/reset";

const api = createFakeApi();
let replace: ReturnType<typeof vi.fn<(url: string) => void>>;

beforeEach(() => {
  replace = vi.fn<(url: string) => void>();

  vi.stubGlobal("location", {
    ...window.location,
    replace,
  });

  api.on["GET /shop-session"] = refused(403, "SECOND_FACTOR_REQUIRED");
  api.on[STATUS] = ok({ isOn: false, setUp: "allowed" });
  api.on[SET_UP] = ok(SHOWN);
  api.on[CODE] = { status: 204 };
});

afterEach(() => vi.unstubAllGlobals());

const openPage = () =>
  renderPage(() => (
    <ShopLayout>{(session) => <TwoStep session={session} />}</ShopLayout>
  ));

async function start() {
  await openPage();
  type("Your password", "correct-horse");
  await press("Continue");
}

async function turnOn(code = "123456") {
  if (
    !screen.getByRole<HTMLInputElement>("checkbox").ariaChecked?.match(/true/)
  ) {
    screen.getByRole("checkbox").click();
  }

  type("Code from your app", code);
  await press("Turn on two-step sign-in");
}

describe("setting it up", () => {
  it("is offered to an owner who needs it to get in", async () => {
    await start();
    screen.getByText("A password isn't enough here");

    expect(api.sent).toEqual([
      { url: "/second-factor/set-up", password: "correct-horse" },
    ]);

    expect(document.activeElement).toBe(
      screen.getByRole("group", { name: "Set up your phone" }),
    );

    screen.getByText("It isn't on yet");
    screen.getByTitle(/Picture to scan/);
    screen.getByText("JBSW Y3DP EHPK 3PXP JBSW Y3DP EHPK 3PXP");
    screen.getByText("aaaaa-11111");
    screen.getByText("bbbbb-22222");

    await turnOn(" 123456");

    expect(api.sent.at(-1)).toEqual({
      url: "/second-factor/confirm",
      code: "123456",
    });

    expect(replace).toHaveBeenCalledWith("/two-step");
  });

  it("survives a look at another window", async () => {
    await start();
    type("Code from your app", "123");

    for (let round = 0; round < 2; round += 1) {
      let answer = () => {};

      api.on["GET /shop-session"] = () =>
        new Promise((resolve) => {
          answer = () => resolve(refused(403, "SECOND_FACTOR_REQUIRED"));
        });

      fireEvent(window, new Event("focus"));
      await settle();
      // The page also has to stay while nobody knows the answer yet.
      screen.getByText("aaaaa-11111");
      answer();
      await settle();
    }

    // Nor does it matter if there is no answer.
    for (const reply of ["no reply", { status: 503 }] as const) {
      api.on["GET /shop-session"] = reply;
      fireEvent(window, new Event("focus"));
      await settle();
      screen.getByText("aaaaa-11111");
    }

    expect(api.count("GET /shop-session")).toBe(5);
    screen.getByText("aaaaa-11111");
    expect(field("Code from your app").value).toBe("123");
    expect(api.count(SET_UP)).toBe(1);
  });

  it("asks to keep the recovery codes first", async () => {
    await start();
    type("Code from your app", "123456");
    await press("Turn on two-step sign-in");
    screen.getByText(/Write the codes down first/);
    expect(api.count(CODE)).toBe(0);
  });

  it("doesn't start with a wrong password", async () => {
    api.on[SET_UP] = {
      status: 400,
      body: { error: { code: "BAD_REQUEST", message: "It is incorrect" } },
    };

    await start();
    screen.getByText("It is incorrect");
    expect(document.body.textContent).not.toContain("aaaaa");
    api.on[SET_UP] = ok(SHOWN);
    await press("Continue");
    screen.getByText("aaaaa-11111");
  });

  it("needs a password", async () => {
    await openPage();
    await press("Continue");
    screen.getByText("Enter your password");
    expect(api.sent).toEqual([]);
  });

  it("starts again when the reply is lost", async () => {
    api.on[SET_UP] = "no reply";
    await start();
    screen.getByText(/Nothing is on yet/);
    api.on[SET_UP] = ok(SHOWN);
    await press("Continue");
    screen.getByText("aaaaa-11111");
  });

  it("keeps everything on the page after a wrong code", async () => {
    api.on[CODE] = refused(400, "WRONG_CODE");
    await start();
    await turnOn();
    screen.getByText(/This code isn't right/);
    screen.getByText("aaaaa-11111");
    expect(replace).not.toHaveBeenCalled();
    api.on[CODE] = { status: 204 };
    await turnOn("654321");
    expect(replace).toHaveBeenCalledWith("/two-step");
  });

  it("leaves when the session is over", async () => {
    api.on[CODE] = "no reply";
    await start();
    await turnOn();
    screen.getByText(/The server's answer didn't arrive/);
    api.on[CODE] = refused(401);
    await turnOn();
    expect(document.body.textContent).toBe("Signed out.");
    expect(replace).toHaveBeenCalledWith("/sign-in");
  });

  it.each([
    ["needs_link", "You need a new password link first"],
    ["not_owner", "Only owners use this. You sign in with your password."],
  ])("isn't offered when it is %s", async (setUp, text) => {
    api.on[STATUS] = ok({ isOn: false, setUp });
    await openPage();
    screen.getByText(text);
    expect(document.querySelector("form")).toBeNull();
  });

  it("can load again", async () => {
    api.on[STATUS] = "no reply";
    await openPage();
    screen.getByText("Couldn't load this");
    api.on[STATUS] = ok({ isOn: false, setUp: "allowed" });
    await press("Try again");
    field("Your password");
  });
});

describe("when it is on", () => {
  beforeEach(() => {
    api.on["GET /shop-session"] = ok(
      shopSession({
        context: "remote",
        computerName: null,
        idleMinutes: null,
        secondFactor: true,
      }),
    );

    api.on[STATUS] = ok({ isOn: true, setUp: "allowed" });

    api.on[RESET] = () => {
      api.on[STATUS] = ok({ isOn: false, setUp: "allowed" });

      return ok({});
    };
  });

  it("leads an owner elsewhere to registering a computer", async () => {
    await openPage();
    screen.getByText("Two-step sign-in is on");

    expect(
      screen
        .getByRole("link", { name: "Register this computer" })
        .getAttribute("href"),
    ).toBe("/settings/computers");
  });

  it("can move to another phone after a confirmation", async () => {
    await openPage();
    await press("Set up another phone");
    expect(document.activeElement).toBe(button("Cancel"));
    await press("Cancel");
    expect(api.sent).toEqual([]);
    await press("Set up another phone");
    await press("Yes, use another phone");

    expect(api.sent).toEqual([
      {
        url: "/staff/ratna/second-factor/reset",
        actionId: expect.any(String) as string,
        membershipId: "ratna",
      },
    ]);

    screen.getByText("Your old phone no longer works");
    expect(document.activeElement).toBe(field("Your password"));
  });

  it("checks a lost reply with the same request", async () => {
    const reset = api.on[RESET];

    api.on[RESET] = "no reply";
    await openPage();
    await press("Set up another phone");
    await press("Yes, use another phone");
    screen.getByText("Outcome unknown");
    api.on[RESET] = reset ?? "no reply";
    await press("Check again");
    expect(api.sent[1]).toEqual(api.sent[0]);
    field("Your password");
  });

  it("offers that only in a session that began with a code", async () => {
    api.on["GET /shop-session"] = ok(shopSession({ idleMinutes: null }));
    await openPage();
    screen.getByText("Two-step sign-in is on");
    expect(screen.queryByText("Set up another phone")).toBeNull();
    expect(screen.queryByText("Register this computer")).toBeNull();
  });
});
