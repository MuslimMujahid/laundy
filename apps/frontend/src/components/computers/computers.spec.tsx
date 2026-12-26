import { onlineManager } from "@tanstack/react-query";
import { act, fireEvent, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ShopLayout } from "@/components/shop/shop-layout";
import type { ShopComputer } from "@/lib/services/api/computers/computers.api";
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
import { Computers } from "./computers";

const LIST = "GET /shop-computers";
const REGISTER = "POST /shop-computers";
const REMOVE = "POST /shop-computers/desk/remove";

const computerOf = (changes: Partial<ShopComputer> = {}): ShopComputer => ({
  id: "desk",
  name: "Front desk",
  registeredAt: "2026-12-25T02:30:00.000Z",
  registeredBy: "Bu Ratna",
  removedAt: null,
  removedBy: null,
  isCurrent: false,
  ...changes,
});

const REMOVED = {
  removedAt: "2026-12-26T02:30:00.000Z",
  removedBy: "Pak Eko",
};

const api = createFakeApi();
let computers: ShopComputer[];

beforeEach(() => {
  computers = [computerOf()];

  api.on["GET /shop-session"] = ok(
    shopSession({
      context: "remote",
      computerName: null,
      idleMinutes: null,
      secondFactor: true,
    }),
  );

  api.on[LIST] = () => ok(computers);

  api.on[REGISTER] = ({ name }) => {
    const saved = computerOf({ id: "new", name: name as string });

    computers = [saved, ...computers.filter(({ id }) => id !== "new")];

    return ok(saved);
  };

  api.on[REMOVE] = () => {
    computers = computers.map((computer) =>
      computer.id === "desk" ? { ...computer, ...REMOVED } : computer,
    );

    return ok(computers.find(({ id }) => id === "desk"));
  };
});

afterEach(() => {
  onlineManager.setOnline(true);
  vi.restoreAllMocks();
});

const openPage = () =>
  renderPage(() => (
    <ShopLayout>
      {(session, { signOut }) => (
        <Computers session={session} onSignOut={signOut} />
      )}
    </ShopLayout>
  ));

const item = (name: string) => screen.getByRole("listitem", { name });

describe("the list", () => {
  it("shows who registered and removed each computer, and when", async () => {
    computers = [
      computerOf({ isCurrent: true }),
      computerOf({ id: "old", name: "Old desk", ...REMOVED }),
    ];

    await openPage();
    expect(item("Front desk").textContent).toContain("You are using this one");

    expect(item("Front desk").textContent).toContain(
      "Registered 25 December 2026, 09:30 by Bu Ratna",
    );

    expect(item("Old desk").textContent).toContain(
      "Removed 26 December 2026, 09:30 by Pak Eko",
    );

    expect(item("Old desk").textContent).not.toContain("You are using");

    expect(
      screen.queryByRole("button", { name: "Remove Old desk" }),
    ).toBeNull();
  });

  it("says why nobody removed a computer after a restore", async () => {
    computers = [computerOf({ ...REMOVED, removedBy: null })];
    await openPage();

    expect(item("Front desk").textContent).toContain(
      "Removed 26 December 2026, 09:30 because the records came back from a backup",
    );
  });

  it("says when there is none", async () => {
    computers = [];
    await openPage();
    screen.getByText(/No computer is registered yet/);
  });

  it("can load again", async () => {
    api.on[LIST] = "no reply";
    await openPage();
    screen.getByText("Couldn't load the computers");
    api.on[LIST] = () => ok(computers);
    await press("Try again");
    item("Front desk");
  });
});

describe("registering this computer", () => {
  it("gives it a name, and says to sign out", async () => {
    await openPage();
    type("Name", "  Counter ");
    await press("Register this computer");

    expect(api.sent).toEqual([
      {
        url: "/shop-computers",
        actionId: expect.any(String) as string,
        membershipId: "ratna",
        name: "Counter",
      },
    ]);

    screen.getByText("Counter is registered");
    screen.getByText(/Sign out now/);
    item("Counter");
    expect(screen.queryByLabelText("Name")).toBeNull();

    expect(document.activeElement).toBe(
      screen.getByRole("region", { name: "Computers" }),
    );
  });

  it("leaves with the button that says so", async () => {
    // jsdom can't load another page, and reports that on the console.
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    api.on["POST /api/auth/sign-out"] = ok({ success: true });
    await openPage();
    type("Name", "Counter");
    await press("Register this computer");

    const notice = within(
      screen
        .getByText("Counter is registered")
        .closest("[role=status]") as HTMLElement,
    );

    fireEvent.click(notice.getByRole("button", { name: "Sign out" }));
    await screen.findByText("Signed out.");
  });

  it("needs a name", async () => {
    await openPage();
    await press("Register this computer");
    screen.getByText("Give this computer a name");
    type("Name", "x".repeat(61));
    await press("Register this computer");
    screen.getByText("Use at most 60 characters");
    expect(api.sent).toEqual([]);
  });

  it("isn't offered at a computer of the shop", async () => {
    api.on["GET /shop-session"] = ok(shopSession({ idleMinutes: null }));
    await openPage();
    screen.getByText(/You are using Counter/);

    expect(document.querySelector("form")).toBe(
      screen.queryByRole("search")?.closest("form") ??
        document.querySelector("header form"),
    );

    expect(screen.queryByText("Register this computer")).toBeNull();
  });

  it("checks a lost reply with the same request", async () => {
    const register = api.on[REGISTER];

    api.on[REGISTER] = "no reply";
    await openPage();
    type("Name", "Counter");
    await press("Register this computer");
    screen.getByText("Outcome unknown");
    await press("Register this computer");
    expect(api.sent).toHaveLength(1);
    api.on[REGISTER] = register ?? "no reply";
    await press("Check again");
    expect(api.sent[1]).toEqual(api.sent[0]);
    screen.getByText("Counter is registered");
  });

  it("shows why it was refused", async () => {
    api.on[REGISTER] = refused(403, "SECOND_FACTOR_REQUIRED");
    await openPage();
    type("Name", "Counter");
    await press("Register this computer");
    screen.getByText("Nothing was changed");
    screen.getByText("Refused: SECOND_FACTOR_REQUIRED");
    expect(field("Name").value).toBe("Counter");
  });

  it("sends nothing while disconnected", async () => {
    await openPage();
    type("Name", "Counter");
    act(() => onlineManager.setOnline(false));
    await press("Register this computer");
    screen.getByText(/Disconnected/);
    screen.getByText("This may be out of date");
    expect(api.sent).toEqual([]);
  });
});

describe("removing one", () => {
  it("asks first", async () => {
    await openPage();
    await press("Remove Front desk");
    expect(document.activeElement).toBe(button("Cancel"));

    expect(item("Front desk").textContent).toContain(
      "Whoever is working on it",
    );

    await press("Cancel");
    expect(api.sent).toEqual([]);
    await press("Remove Front desk");
    await press("Yes, remove");

    expect(api.sent).toEqual([
      { url: "/shop-computers/desk/remove", membershipId: "ratna" },
    ]);

    expect(item("Front desk").textContent).toContain("Front desk was removed");
    expect(item("Front desk").textContent).toContain("by Pak Eko");
    expect(document.activeElement).toBe(item("Front desk"));
  });

  it("checks a lost reply", async () => {
    const remove = api.on[REMOVE];

    api.on[REMOVE] = "no reply";
    await openPage();
    await press("Remove Front desk");
    await press("Yes, remove");
    screen.getByText("Outcome unknown");
    api.on[REMOVE] = remove ?? "no reply";
    await press("Check again");
    screen.getByText("Front desk was removed");
  });

  it("closes the page of an owner who removes their own", async () => {
    const remove = api.on[REMOVE];

    api.on["GET /shop-session"] = ok(shopSession({ idleMinutes: null }));
    computers = [computerOf({ isCurrent: true })];

    api.on[REMOVE] = (body) => {
      api.on["GET /shop-session"] = refused(403, "COMPUTER_NOT_REGISTERED");

      return typeof remove === "function" ? remove(body) : "no reply";
    };

    await openPage();
    await press("Remove Front desk");
    expect(item("Front desk").textContent).toContain("you lose access too");
    await press("Yes, remove");
    screen.getByText("This isn't a computer of the shop");
    expect(document.body.textContent).not.toContain("Front desk");
  });
});
