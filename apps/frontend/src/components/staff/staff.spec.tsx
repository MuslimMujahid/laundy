import { onlineManager, QueryClientProvider } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { AxiosError, type InternalAxiosRequestConfig } from "axios";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ShopLayout } from "@/components/shop/shop-layout";
import { createQueryClient } from "@/lib/query-client";
import { api } from "@/lib/services/api/api";
import type { StaffRole } from "@/lib/services/api/shop/shop.api";
import type { StaffMember } from "@/lib/services/api/staff/staff.api";
import { staffQueryOptions } from "@/lib/services/api/staff/staff.queries";
import { settle } from "@/lib/testing/settle";
import { Staff } from "./staff";

const memberOf = (changes: Partial<StaffMember>): StaffMember => ({
  membershipId: "dewi",
  name: "Dewi",
  email: "dewi@example.com",
  roles: ["counter"],
  active: true,
  signIn: "ready",
  secondFactor: false,
  revision: 1,
  ...changes,
});

const STAFF = [
  memberOf({}),
  memberOf({
    membershipId: "ratna",
    name: "Bu Ratna",
    email: "ratna@example.com",
    roles: ["owner"],
  }),
  memberOf({
    membershipId: "eko",
    name: "Eko",
    email: "eko@example.com",
    active: false,
    revision: 3,
  }),
];

type Outcome =
  "saved" | "lost before" | "lost after" | "someone else" | "changed since";

type Sent = Record<string, unknown> & { url: string; actionId: string };

/** Keeps staff like the real backend, under the real Axios client. */
class FakeBackend {
  staff = STAFF;
  roles: StaffRole[] = ["owner"];
  context: "shop" | "remote" = "shop";
  secondFactor = true;
  /** What happens to each change. Later ones succeed. */
  outcomes: Outcome[] = [];
  sent: Sent[] = [];
  savedIds = new Map<string, string>();
  links = 0;
  /** The status that every load of the staff gets, or null when it works. */
  loadFailure: number | "no reply" | null = null;
  /** Holds back the answers to changes until it resolves. */
  gate: Promise<void> = Promise.resolve();

  close(): () => void {
    let open = () => {};

    this.gate = new Promise((resolve) => {
      open = resolve;
    });

    return open;
  }

  /** Another owner changes someone. */
  change(membershipId: string, changes: Partial<StaffMember>) {
    this.staff = this.staff.map((member) =>
      member.membershipId === membershipId
        ? { ...member, revision: member.revision + 1, ...changes }
        : member,
    );
  }

  handle = async (config: InternalAxiosRequestConfig) => {
    const { method, url = "", data } = config;

    if (url === "/shop-session") {
      return this.reply(config, 200, {
        shop: {
          id: "shop-a",
          name: "Shop A",
          timeZone: "Asia/Jakarta",
          operatingMode: "web",
          sendsWhatsapp: false,
          offersDelivery: false,
        },
        membershipId: "ratna",
        roles: this.roles,
        context: this.context,
        computerName: "Counter",
        idleMinutes: null,
        secondFactor: this.secondFactor,
      });
    }

    if (method === "get" && url === "/staff") {
      this.staff = [...this.staff].sort((one, other) =>
        one.name.localeCompare(other.name),
      );

      return this.loadFailure === null
        ? this.reply(config, 200, this.staff)
        : this.fail(config, this.loadFailure);
    }

    const body = JSON.parse(data as string) as Sent;
    const outcome = this.outcomes.shift() ?? "saved";

    this.sent.push({ ...body, url });
    await this.gate;

    if (outcome === "lost before") {
      return this.fail(config, "no reply");
    }

    if (outcome === "someone else") {
      return this.fail(config, 409, "SESSION_CHANGED");
    }

    const [, , staffId, kind] = url.split("/");

    if (kind === "password-link") {
      if (!this.staff.find((one) => one.membershipId === staffId)?.active) {
        return this.fail(config, 409, "STAFF_CHANGED");
      }

      this.links += 1;

      return outcome === "saved"
        ? this.reply(config, 201, {
            token: `token-${this.links}`,
            expiresAt: "2026-12-27T02:30:00.000Z",
          })
        : this.fail(config, "no reply");
    }

    const savedId =
      this.savedIds.get(body.actionId) ?? this.save(body, staffId);

    if (savedId === null) {
      return this.fail(
        config,
        409,
        staffId === undefined ? "EMAIL_TAKEN" : "STAFF_CHANGED",
      );
    }

    if (outcome === "changed since") {
      this.change(savedId, { roles: ["processing"] });
    }

    return outcome === "lost after"
      ? this.fail(config, "no reply")
      : this.reply(
          config,
          200,
          this.staff.find(({ membershipId }) => membershipId === savedId),
        );
  };

  /** Returns whom it was about, or null when it is refused. */
  private save(
    { actionId, ...body }: Sent,
    staffId: string | undefined,
  ): string | null {
    if (staffId === undefined) {
      const added = body as unknown as StaffMember;

      if (this.staff.some(({ email }) => email === added.email)) {
        return null;
      }

      const membershipId = `id-${added.name}`;

      this.staff = [
        ...this.staff,
        memberOf({
          membershipId,
          name: added.name,
          email: added.email,
          roles: added.roles,
          signIn: "no_password",
        }),
      ];

      this.savedIds.set(actionId, membershipId);

      return membershipId;
    }

    const member = this.staff.find(
      ({ membershipId }) => membershipId === staffId,
    );

    if (!("expectedRevision" in body)) {
      if (!member?.secondFactor) {
        return null;
      }

      // Their roles and activity stay, and so does the revision.
      this.staff = this.staff.map((one) =>
        one === member ? { ...one, secondFactor: false } : one,
      );

      this.savedIds.set(actionId, staffId);

      return staffId;
    }

    if (member?.revision !== body.expectedRevision) {
      return null;
    }

    const { roles, active } = body as unknown as StaffMember;

    this.change(staffId, { roles, active });
    this.savedIds.set(actionId, staffId);

    return staffId;
  }

  private reply(
    config: InternalAxiosRequestConfig,
    status: number,
    data: unknown,
  ) {
    return { status, data: { data }, statusText: "", headers: {}, config };
  }

  private fail(
    config: InternalAxiosRequestConfig,
    status: number | "no reply",
    code = "FAILED",
  ): never {
    if (status === "no reply") {
      throw new AxiosError("Network Error", AxiosError.ERR_NETWORK, config);
    }

    const data = { error: { code, message: `Refused: ${code}`, details: {} } };

    throw new AxiosError("Failed", undefined, config, undefined, {
      status,
      data,
      statusText: "",
      headers: {},
      config,
    });
  }
}

const originalAdapter = api.defaults.adapter;
let backend: FakeBackend;
let queryClient: ReturnType<typeof createQueryClient>;

beforeEach(() => {
  backend = new FakeBackend();
  api.defaults.adapter = backend.handle;
  queryClient = createQueryClient();
  queryClient.setDefaultOptions({ queries: { retry: false } });
});

afterEach(() => {
  api.defaults.adapter = originalAdapter;
  onlineManager.setOnline(true);
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

/** Opens the page, and then one of the people on it. */
async function openPage(name?: string) {
  const router = createRouter({
    routeTree: createRootRoute({
      component: () => (
        <ShopLayout>
          {({ shop, membershipId, secondFactor }) => (
            <Staff
              membershipId={membershipId}
              hasSecondFactor={secondFactor}
              timeZone={shop.timeZone}
            />
          )}
        </ShopLayout>
      ),
    }),
    history: createMemoryHistory(),
  });

  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router as never} />
    </QueryClientProvider>,
  );

  await settle();

  if (name) {
    await open(name);
  }
}

const list = () => within(screen.getByRole("list", { name: "Everyone" }));

const row = (name: string) =>
  list().getByRole("button", { name: new RegExp(`^${name} `) });

async function open(name: string) {
  row(name).focus();
  fireEvent.click(row(name));
  await settle();
}

const button = (name: string | RegExp) => screen.getByRole("button", { name });
const person = (name: string) => screen.getByRole("region", { name });
const box = (name: string) => screen.getByRole("checkbox", { name });

async function press(name: string | RegExp) {
  // Like a real press, which also moves the focus there.
  button(name).focus();
  fireEvent.click(button(name));
  await settle();
}

function type(name: string, value: string) {
  fireEvent.change(screen.getByRole("textbox", { name }), {
    target: { value },
  });
}

async function refresh() {
  await act(() => queryClient.invalidateQueries(staffQueryOptions()));
  await settle();
}

async function add({ name = "Budi", email = "budi@example.com" } = {}) {
  await press("Add someone");
  type("Name", name);
  type("Email address", email);
  fireEvent.click(box("Processing"));
  fireEvent.click(box("Counter"));
  await press("Add");
}

describe("the list", () => {
  it("shows what everyone does and who can't sign in yet", async () => {
    backend.staff = [
      memberOf({ roles: ["counter", "processing"], signIn: "no_password" }),
      ...STAFF.slice(1),
    ];

    await openPage();

    expect(row("Dewi").textContent).toBe(
      "Dewi Counter, Processing. No password yet",
    );

    expect(row("Bu Ratna").textContent).toBe("Bu Ratna Owner. This is you");
    expect(row("Eko").textContent).toBe("Eko Deactivated");
    // Nobody is open yet.
    expect(document.body.textContent).not.toContain("dewi@example.com");

    await open("Dewi");
    expect(row("Dewi").getAttribute("aria-current")).toBe("true");
    expect(document.activeElement).toBe(person("Dewi"));
    expect(person("Dewi").textContent).toContain("dewi@example.com");
    expect(person("Dewi").textContent).toContain("Counter, Processing");
    expect(person("Dewi").textContent).toContain("No password yet");
  });

  it("offers owners nothing for themselves", async () => {
    await openPage("Bu Ratna");
    expect(within(person("Bu Ratna")).queryAllByRole("button")).toEqual([]);
    expect(person("Bu Ratna").textContent).toContain("This is you.");
  });

  it("offers someone deactivated only the way back", async () => {
    await openPage("Eko");

    expect(
      within(person("Eko"))
        .getAllByRole("button")
        .map(({ textContent }) => textContent),
    ).toEqual(["Reactivate"]);
  });

  it.each<[StaffRole[], "shop" | "remote", boolean]>([
    [["owner"], "remote", true],
    [["owner", "counter"], "shop", true],
    [["counter", "processing"], "shop", false],
  ])("links to it for %s, %s: %s", async (roles, context, isLinked) => {
    backend.roles = roles;
    backend.context = context;
    await openPage();

    expect(screen.queryByRole("link", { name: "Staff" }) !== null).toBe(
      isLinked,
    );
  });

  it("can be loaded again after it failed", async () => {
    backend.loadFailure = "no reply";
    await openPage();
    screen.getByText("Couldn't load the staff");
    backend.loadFailure = null;
    await press("Try again");
    row("Dewi");
  });

  it("stays on the page, marked as old, when it can't be refreshed", async () => {
    await openPage();
    backend.loadFailure = "no reply";
    await refresh();
    screen.getByText("This may be out of date");
    row("Dewi");
  });

  it("leads back from a person on a phone", async () => {
    await openPage("Dewi");
    await press("All staff");
    expect(screen.queryByRole("region", { name: "Dewi" })).toBeNull();
    expect(document.activeElement).toBe(row("Dewi"));
    await press("Add someone");
    await press("All staff");
    expect(document.activeElement).toBe(button("Add someone"));
  });

  it("goes away when it is refused", async () => {
    await openPage("Dewi");
    backend.loadFailure = 403;
    await refresh();
    screen.getByText("Couldn't load the staff");
    expect(document.body.textContent).not.toContain("dewi@example.com");
  });
});

describe("adding someone", () => {
  it("sends their name, address and roles, and says what comes next", async () => {
    await openPage();
    await add({ name: "  Budi ", email: " budi@example.com " });

    expect(backend.sent).toEqual([
      {
        url: "/staff",
        actionId: expect.any(String) as string,
        membershipId: "ratna",
        name: "Budi",
        email: "budi@example.com",
        roles: ["counter", "processing"],
      },
    ]);

    screen.getByText("Budi was added");
    expect(person("Budi").textContent).toContain("No password yet");
    expect(document.activeElement).toBe(person("Budi"));
    button("Make password link for Budi");
    expect(screen.queryByRole("form", { name: "Add someone" })).toBeNull();
  });

  it("explains what is wrong and sends nothing", async () => {
    await openPage();
    await press("Add someone");
    type("Email address", "budi");
    await press("Add");
    screen.getByText("Enter their name");
    screen.getByText("Enter an email address");
    screen.getByText("Choose at least one");
    expect(box("Counter").getAttribute("aria-invalid")).toBe("true");
    expect(backend.sent).toEqual([]);
  });

  it("keeps what was typed when the address is in use", async () => {
    await openPage();
    await add({ email: "dewi@example.com" });
    screen.getByText(/Someone already signs in with this email address/);
    type("Email address", "budi@example.com");
    await press("Add");
    person("Budi");
    expect(backend.sent[1]?.actionId).not.toBe(backend.sent[0]?.actionId);
  });

  it.each(["lost before", "lost after"] as const)(
    "adds them once when the reply is %s",
    async (outcome) => {
      backend.outcomes = [outcome, "lost before"];
      await openPage();
      await add();
      screen.getByText("Outcome unknown");
      expect(button("Add").getAttribute("aria-disabled")).toBe("true");
      await press("Check again");
      screen.getByText("Outcome unknown");
      await press("Check again");
      screen.getByText("Budi was added");
      expect(list().getAllByText("Budi")).toHaveLength(1);

      expect(new Set(backend.sent.map(({ actionId }) => actionId)).size).toBe(
        1,
      );
    },
  );

  it("doesn't open the form again after another change", async () => {
    await openPage();
    await add();
    await open("Eko");
    await press("Reactivate Eko");
    expect(screen.queryByRole("form", { name: "Add someone" })).toBeNull();
    button("Add someone");
  });

  it("shows them where they belong in the list", async () => {
    await openPage();
    await add();

    expect(
      list()
        .getAllByRole("button")
        .map(({ textContent }) => textContent?.split(" ")[0]),
    ).toEqual(["Bu", "Budi", "Dewi", "Eko"]);
  });

  it("forgets a refusal on cancel", async () => {
    await openPage();
    await add({ email: "dewi@example.com" });
    await press("Cancel");
    expect(screen.queryByText("The change was not saved")).toBeNull();
  });

  it("shows them even if the list can't be loaded again", async () => {
    await openPage();
    await press("Add someone");
    backend.loadFailure = "no reply";
    type("Name", "Budi");
    type("Email address", "budi@example.com");
    fireEvent.click(box("Counter"));
    await press("Add");
    person("Budi");
  });
});

describe("changing someone's access", () => {
  it("sends every role and shows what counts now", async () => {
    await openPage("Dewi");
    await press("Change access of Dewi");
    expect(box("Counter").getAttribute("aria-checked")).toBe("true");
    expect(document.activeElement).toBe(box("Counter"));
    fireEvent.click(box("Counter"));
    fireEvent.click(box("Processing"));
    await press("Save access");

    expect(backend.sent).toEqual([
      {
        url: "/staff/dewi/access",
        actionId: expect.any(String) as string,
        membershipId: "ratna",
        expectedRevision: 1,
        roles: ["processing"],
        active: true,
      },
    ]);

    screen.getByText("The access of Dewi was saved");
    screen.getByText("From now on: Processing.");
    expect(screen.queryByRole("form")).toBeNull();
    expect(document.activeElement).toBe(person("Dewi"));
  });

  it.each([
    ["nothing", [], "This is what they do already"],
    ["no role left", ["Counter"], "Choose at least one"],
  ])("refuses %s", async (_, pressed, message) => {
    await openPage("Dewi");
    await press("Change access of Dewi");
    pressed.forEach((name) => fireEvent.click(box(name)));
    await press("Save access");
    screen.getByText(new RegExp(message));
    expect(backend.sent).toEqual([]);
  });

  it("can take away one of several roles", async () => {
    backend.change("dewi", { roles: ["counter", "processing"] });
    await openPage("Dewi");
    await press("Change access of Dewi");
    fireEvent.click(box("Processing"));
    await press("Save access");
    expect(backend.sent).toMatchObject([{ roles: ["counter"] }]);
  });

  it("closes the form when another owner was first", async () => {
    await openPage("Dewi");
    await press("Change access of Dewi");
    backend.change("dewi", { roles: ["processing"] });
    fireEvent.click(box("Owner"));
    await press("Save access");
    screen.getByText("Someone else changed this person first.");
    expect(screen.queryByRole("form")).toBeNull();
    expect(person("Dewi").textContent).toContain("Processing");
    expect(document.activeElement).toBe(person("Dewi"));
  });

  it("says so when another change came after it", async () => {
    backend.outcomes = ["changed since"];
    await openPage("Dewi");
    await press("Change access of Dewi");
    fireEvent.click(box("Owner"));
    await press("Save access");
    screen.getByText("Saved, but changed again since");
    expect(person("Dewi").textContent).toContain("Processing");
  });

  it("forgets what was chosen on cancel", async () => {
    await openPage("Dewi");
    await press("Change access of Dewi");
    fireEvent.click(box("Owner"));
    await press("Cancel");
    expect(document.activeElement).toBe(person("Dewi"));
    await press("Change access of Dewi");
    expect(box("Owner").getAttribute("aria-checked")).toBe("false");
    expect(backend.sent).toEqual([]);
  });

  it("blocks every other change until the outcome is known", async () => {
    backend.outcomes = ["lost after"];
    await openPage("Eko");
    await press("Reactivate Eko");
    screen.getByText("Outcome unknown");
    await open("Dewi");
    screen.getByText("Outcome unknown");

    expect(
      button("New password link for Dewi").getAttribute("aria-disabled"),
    ).toBe("true");

    await press("Change access of Dewi");
    expect(button("Save access").getAttribute("aria-disabled")).toBe("true");
    await press("Check again");
    screen.getByText("The access of Eko was saved");
    screen.getByText("From now on: Counter.");
    expect(backend.sent).toHaveLength(2);
    expect(backend.sent[1]).toEqual(backend.sent[0]);
  });

  it("removes everything when someone else has signed in", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    backend.outcomes = ["someone else"];
    await openPage("Eko");
    await press("Reactivate Eko");
    expect(document.body.textContent).not.toContain("dewi@example.com");
  });
});

describe("deactivating someone", () => {
  it("asks first, then keeps their roles for later", async () => {
    await openPage("Dewi");
    await press("Deactivate Dewi");
    expect(document.activeElement).toBe(button("Cancel"));
    expect(backend.sent).toEqual([]);
    await press("Yes, deactivate");

    expect(backend.sent).toMatchObject([
      { url: "/staff/dewi/access", roles: ["counter"], active: false },
    ]);

    screen.getByText("Dewi was deactivated");
    expect(person("Dewi").textContent).toContain("Deactivated");
    expect(document.activeElement).toBe(person("Dewi"));
    await press("Reactivate Dewi");

    expect(backend.sent[1]).toMatchObject({
      roles: ["counter"],
      active: true,
      expectedRevision: 2,
    });
  });

  it("does nothing on cancel or a double click", async () => {
    await openPage("Dewi");
    await press("Deactivate Dewi");
    fireEvent.click(button("Yes, deactivate"), { detail: 2 });
    await settle();
    await press("Cancel");
    expect(backend.sent).toEqual([]);
    button("Deactivate Dewi");
  });
});

describe("resetting two-step sign-in", () => {
  beforeEach(() => {
    backend.staff = [
      memberOf({ roles: ["owner"], secondFactor: true }),
      ...STAFF.slice(1),
    ];
  });

  const RESET = "Reset two-step sign-in of Dewi";

  it("asks first, then says what they can do", async () => {
    await openPage("Dewi");
    expect(person("Dewi").textContent).toContain("Two-step sign-in");
    await press(RESET);
    expect(document.activeElement).toBe(button("Cancel"));
    await press("Cancel");
    expect(backend.sent).toEqual([]);
    await press(RESET);
    await press("Yes, reset");

    expect(backend.sent).toEqual([
      {
        url: "/staff/dewi/second-factor/reset",
        actionId: expect.any(String) as string,
        membershipId: "ratna",
      },
    ]);

    screen.getByText("The two-step sign-in of Dewi is off");
    expect(screen.queryByRole("button", { name: RESET })).toBeNull();
    expect(screen.queryByText("Yes, reset")).toBeNull();
    expect(document.activeElement).toBe(person("Dewi"));
  });

  it("checks a lost reply with the same request", async () => {
    backend.outcomes = ["lost after"];
    await openPage("Dewi");
    await press(RESET);
    await press("Yes, reset");
    screen.getByText("Outcome unknown");
    await press("Check again");
    expect(backend.sent[1]).toEqual(backend.sent[0]);
    screen.getByText("The two-step sign-in of Dewi is off");
  });

  it("is only offered after signing in with a code, for who has it", async () => {
    backend.staff = [
      ...backend.staff,
      memberOf({ membershipId: "budi", name: "Budi" }),
    ];

    await openPage("Budi");

    expect(
      screen.queryByRole("button", { name: /sign-in of Budi/ }),
    ).toBeNull();

    await open("Dewi");
    button(RESET);

    backend.secondFactor = false;
    await act(() => queryClient.invalidateQueries());
    await settle();
    expect(screen.queryByRole("button", { name: RESET })).toBeNull();
  });
});

it("lets nobody make owners after only a password", async () => {
  const NOTE = /you need two-step sign-in/;

  backend.staff = [
    memberOf({ roles: ["owner"] }),
    memberOf({ membershipId: "budi", name: "Budi" }),
    ...STAFF.slice(1),
  ];

  await openPage("Dewi");
  button(/password link for Dewi/);
  expect(document.body.textContent).not.toMatch(NOTE);
  backend.secondFactor = false;
  await act(() => queryClient.invalidateQueries());
  await settle();
  expect(document.body.textContent).toMatch(NOTE);
  expect(screen.queryByRole("button", { name: /link for Dewi/ })).toBeNull();
  button("Change access of Dewi");
  await open("Budi");
  button(/password link for Budi/);
});

describe("a password link", () => {
  const field = () =>
    screen.getByRole<HTMLInputElement>("textbox", { name: "Link" });

  it("is shown once, to be copied", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);

    vi.stubGlobal("navigator", { ...navigator, clipboard: { writeText } });
    await openPage("Dewi");
    await press("New password link for Dewi");

    const address = `${window.location.origin}/set-password#token=token-1`;

    expect(backend.sent).toMatchObject([
      { url: "/staff/dewi/password-link", membershipId: "ratna" },
    ]);

    expect(field().value).toBe(address);
    expect(document.activeElement).toBe(field());
    expect(person("Dewi").textContent).toContain("27 December 2026, 09:30");
    await press("Copy link");
    expect(writeText).toHaveBeenCalledWith(address);
    screen.getByText("Copied.");
    await press("Done");
    expect(document.body.textContent).not.toContain("token-1");
    expect(screen.queryByRole("textbox", { name: "Link" })).toBeNull();
    expect(document.activeElement).toBe(person("Dewi"));

    expect(JSON.stringify(queryClient.getMutationCache().getAll())).not.toMatch(
      /token-1/,
    );
  });

  it("can be selected when it can't be copied", async () => {
    const writeText = vi.fn().mockRejectedValue(new Error("Not allowed"));

    vi.stubGlobal("navigator", { ...navigator, clipboard: { writeText } });
    await openPage("Dewi");
    await press("New password link for Dewi");
    await press("Copy link");
    screen.getByText(/The link is selected/);
    expect(document.activeElement).toBe(field());
    expect(field().selectionStart).toBe(0);
    expect(field().selectionEnd).toBe(field().value.length);
  });

  it("is replaced by a newer one", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);

    vi.stubGlobal("navigator", { ...navigator, clipboard: { writeText } });
    await openPage("Dewi");
    await press("New password link for Dewi");
    await press("Copy link");
    await press("New password link for Dewi");
    expect(field().value).toContain("token-2");
    // Only the link from before was copied.
    expect(screen.queryByText("Copied.")).toBeNull();
  });

  it("can be made again when it got lost", async () => {
    backend.outcomes = ["lost after"];
    await openPage("Dewi");
    await press("New password link for Dewi");
    screen.getByText("There is no link to pass on");
    await press("New password link for Dewi");
    expect(screen.queryByText("There is no link to pass on")).toBeNull();
    expect(field().value).toContain("token-2");
  });

  it("doesn't come back after the person was deactivated", async () => {
    await openPage("Dewi");
    await press("New password link for Dewi");
    await press("Deactivate Dewi");
    await press("Yes, deactivate");
    await press("Reactivate Dewi");
    expect(document.body.textContent).not.toContain("Password link for Dewi");
    expect(document.activeElement).toBe(person("Dewi"));
  });

  it("doesn't come back when another owner did that", async () => {
    await openPage("Dewi");
    await press("New password link for Dewi");
    backend.change("dewi", { active: false });
    backend.change("dewi", { active: true });
    await refresh();
    expect(document.body.textContent).not.toContain("Password link for Dewi");
  });

  it("isn't made for someone whom another owner deactivated", async () => {
    await openPage("Dewi");
    backend.change("dewi", { active: false });
    await press("New password link for Dewi");
    screen.getByText("There is no link to pass on");
    expect(person("Dewi").textContent).toContain("Deactivated");
    await press("Reactivate Dewi");
    expect(screen.queryByText("There is no link to pass on")).toBeNull();
  });

  it("goes away when the person is deactivated", async () => {
    await openPage("Dewi");
    await press("New password link for Dewi");
    backend.change("dewi", { active: false });
    await refresh();
    expect(screen.queryByRole("textbox", { name: "Link" })).toBeNull();
  });
});

describe("while disconnected", () => {
  it("sends nothing, and says why", async () => {
    await openPage();
    act(() => onlineManager.setOnline(false));
    await open("Eko");
    await press("Reactivate Eko");
    await open("Dewi");
    await press("New password link for Dewi");
    screen.getByText(/Nothing can be changed until the connection is back/);
    await press("Add someone");
    screen.getByText(/Nothing can be changed until the connection is back/);
    type("Name", "Budi");
    type("Email address", "budi@example.com");
    fireEvent.click(box("Counter"));
    fireEvent.submit(screen.getByRole("form", { name: "Add someone" }));
    await settle();
    expect(backend.sent).toEqual([]);
  });
});
