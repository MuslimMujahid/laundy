import { onlineManager, QueryClientProvider } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { AxiosError, type InternalAxiosRequestConfig } from "axios";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ShopLayout } from "@/components/shop/shop-layout";
import { createQueryClient } from "@/lib/query-client";
import { api } from "@/lib/services/api/api";
import type {
  PriceList,
  SetPricesVariables,
  StaffRole,
} from "@/lib/services/api/shop/shop.api";
import { priceListQueryOptions } from "@/lib/services/api/shop/shop.queries";
import { settle } from "@/lib/testing/settle";
import { Prices } from "./prices";

const LIST: PriceList = {
  version: 1,
  setAt: "2026-12-25T07:00:00.000Z",
  staffName: null,
  services: [
    { serviceId: "bed", label: "Bed Cover", unit: "piece", amountIdr: 25_000 },
    { serviceId: "wash", label: "Cuci Setrika", unit: "kg", amountIdr: 7000 },
    { serviceId: "iron", label: "Setrika Saja", unit: "kg", amountIdr: 4000 },
  ],
};

type Outcome =
  "saved" | "lost before" | "lost after" | "failed" | "someone else";

/** Keeps prices like the real backend, under the real Axios client. */
class FakeBackend {
  list = LIST;
  roles: StaffRole[] = ["owner"];
  context: "shop" | "remote" = "shop";
  /** What happens to each save. Later ones succeed. */
  outcomes: Outcome[] = [];
  sent: SetPricesVariables[] = [];
  /** How often the prices were loaded. */
  loads = 0;
  savedIds = new Set<string>();
  /** The status that every load of the prices gets, or null when it works. */
  loadFailure: number | "no reply" | null = null;
  /** Holds back the answers to saves and prices until it resolves. */
  gate: Promise<void> = Promise.resolve();

  /** Holds answers back from now on. Returns what lets them through. */
  close(): () => void {
    let open = () => {};

    this.gate = new Promise((resolve) => {
      open = resolve;
    });

    return open;
  }

  /** Another owner sets a price. */
  change(serviceId: string, amountIdr: number) {
    this.list = {
      version: this.list.version + 1,
      setAt: "2026-12-25T08:00:00.000Z",
      staffName: "Pak Hadi",
      services: this.list.services.map((service) =>
        service.serviceId === serviceId ? { ...service, amountIdr } : service,
      ),
    };
  }

  handle = async (config: InternalAxiosRequestConfig) => {
    const { method, url, data } = config;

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
        membershipId: "ada",
        roles: this.roles,
        context: this.context,
      });
    }

    if (url !== "/rates") {
      throw new Error(`Unexpected request: ${url}`);
    }

    if (method === "get") {
      this.loads += 1;
      await this.gate;

      return this.loadFailure === null
        ? this.reply(config, 200, this.list)
        : this.fail(config, this.loadFailure);
    }

    const variables = JSON.parse(data as string) as SetPricesVariables;
    const outcome = this.outcomes.shift() ?? "saved";

    this.sent.push(variables);
    await this.gate;

    if (outcome === "lost before") {
      return this.fail(config, "no reply");
    }

    if (outcome === "failed") {
      return this.fail(config, 403, "FORBIDDEN");
    }

    if (outcome === "someone else") {
      return this.fail(config, 409, "SESSION_CHANGED");
    }

    if (!this.savedIds.has(variables.actionId)) {
      if (variables.expectedVersion !== this.list.version) {
        return this.fail(config, 409, "RATES_CHANGED");
      }

      this.save(variables);
    }

    return outcome === "saved"
      ? this.reply(config, 201, this.list)
      : this.fail(config, "no reply");
  };

  private save({ actionId, prices, newServices }: SetPricesVariables) {
    const kept = prices.flatMap(({ serviceId, amountIdr }) =>
      this.list.services
        .filter((service) => service.serviceId === serviceId)
        .map((service) => ({ ...service, amountIdr })),
    );

    const added = newServices.map((service) => ({
      ...service,
      serviceId: `id-${service.label}`,
    }));

    this.savedIds.add(actionId);

    this.list = {
      version: this.list.version + 1,
      setAt: "2026-12-25T09:30:00.000Z",
      staffName: "Bu Ratna",
      services: [...kept, ...added],
    };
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
});

async function openPage() {
  const router = createRouter({
    routeTree: createRootRoute({
      component: () => (
        <ShopLayout>
          {({ shop, membershipId }) => (
            <Prices membershipId={membershipId} timeZone={shop.timeZone} />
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
}

const field = (name: string | RegExp) =>
  screen.getByRole<HTMLInputElement>("textbox", { name });

const button = (name: string | RegExp) => screen.getByRole("button", { name });

function type(name: string | RegExp, value: string) {
  fireEvent.change(field(name), { target: { value } });
}

async function press(name: string | RegExp) {
  // Like a real press, which also moves the focus there.
  button(name).focus();
  fireEvent.click(button(name));
  await settle();
}

const changes = () =>
  within(screen.getByRole("region", { name: "Changes" }))
    .getAllByRole("listitem")
    .map(({ textContent }) => textContent);

const expectNoChanges = () =>
  within(screen.getByRole("region", { name: "Changes" })).getByText(
    "Nothing is different yet.",
  );

async function refresh() {
  await act(() => queryClient.invalidateQueries(priceListQueryOptions()));
  await settle();
}

async function addService(name: string, unit: RegExp | null, price: string) {
  await press("Add a service");
  type("Name", name);

  if (unit) {
    fireEvent.click(screen.getByRole("radio", { name: unit }));
  }

  type(/^Price in rupiah/, price);
}

const WASH = /^Cuci Setrika/;
const BED = /^Bed Cover/;

describe("the prices of a shop", () => {
  it("are shown with their units and when they were set", async () => {
    await openPage();

    expect(field("Cuci Setrika (rupiah per kg)").value).toBe("7,000");
    expect(field("Bed Cover (rupiah per piece)").value).toBe("25,000");
    screen.getByText(/^Set when the shop was set up, 25 December 2026, 14:00/);
    expectNoChanges();
  });

  it("list what is new before it is saved, then who set it", async () => {
    await openPage();
    type(WASH, "8.000");

    expect(changes()).toEqual(["Cuci Setrika: Rp7,000 to Rp8,000/kg"]);
    expect(backend.sent).toEqual([]);

    await press("Save prices");

    expect(backend.sent).toMatchObject([
      {
        membershipId: "ada",
        expectedVersion: 1,
        prices: [
          { serviceId: "bed", amountIdr: 25_000 },
          { serviceId: "wash", amountIdr: 8000 },
          { serviceId: "iron", amountIdr: 4000 },
        ],
        newServices: [],
      },
    ]);

    expect(screen.getByRole("status").textContent).toContain("Prices saved");
    expect(field(WASH).value).toBe("8,000");
    expectNoChanges();
    screen.getByText(/^Set by Bu Ratna, 25 December 2026, 16:30/);
  });

  it("can change twice in a row", async () => {
    await openPage();
    type(WASH, "8000");
    await press("Save prices");
    type(BED, "30000");

    // The result of the first save no longer describes what is on the page.
    expect(screen.queryByText("Prices saved")).toBeNull();
    expect(changes()).toEqual(["Bed Cover: Rp25,000 to Rp30,000/piece"]);

    await press("Save prices");

    expect(backend.sent.map(({ expectedVersion }) => expectedVersion)).toEqual([
      1, 2,
    ]);

    expect(backend.sent[0]?.actionId).not.toBe(backend.sent[1]?.actionId);
    screen.getByText("Prices saved");
    expect(field(BED).value).toBe("30,000");
  });

  it("can start from nothing", async () => {
    backend.list = { version: 0, setAt: null, staffName: null, services: [] };
    await openPage();
    screen.getByText(/This shop has no prices yet/);
    await addService(" Sprei ", /piece/, "10000");
    await press("Save prices");

    expect(backend.sent).toMatchObject([
      {
        expectedVersion: 0,
        prices: [],
        newServices: [{ label: "Sprei", unit: "piece", amountIdr: 10_000 }],
      },
    ]);

    expect(field(/^Sprei/).value).toBe("10,000");
    expect(screen.queryByText(/This shop has no prices yet/)).toBeNull();
  });
});

describe("the services on offer", () => {
  it("can be added and stopped together", async () => {
    await openPage();
    await addService("Sprei", /weight/, "9000");
    await press("Stop offering Setrika Saja");

    expect(field(/^Setrika Saja/).readOnly).toBe(true);

    expect(changes()).toEqual([
      "Setrika Saja: no longer offered",
      "Sprei: new, Rp9,000/kg",
    ]);

    await press("Save prices");

    expect(backend.sent[0]?.prices.map(({ serviceId }) => serviceId)).toEqual([
      "bed",
      "wash",
    ]);

    expect(backend.sent[0]?.newServices).toEqual([
      { label: "Sprei", unit: "kg", amountIdr: 9000 },
    ]);

    // Saved, so the row for a new service is gone.
    expect(screen.queryByRole("textbox", { name: "Name" })).toBeNull();
    expect(field(/^Sprei/).value).toBe("9,000");
  });

  it("stay if the owner thinks better of it", async () => {
    await openPage();
    await press("Stop offering Bed Cover");
    await press("Keep Bed Cover");
    await addService("Sprei", /piece/, "9000");
    await press("Remove this row");
    expect(document.activeElement).toBe(button("Add a service"));
    expectNoChanges();
    await press("Save prices");
    screen.getByText(/Change at least one price/);
    expect(backend.sent).toEqual([]);
  });

  it("start at the name of a new one", async () => {
    await openPage();
    await press("Add a service");
    expect(document.activeElement).toBe(field("Name"));
  });
});

describe("what can't be saved", () => {
  it.each(["", "0", "1.5", "7,50", "-1", "10000001", "Rp8000"])(
    "is a price of %o",
    async (price) => {
      await openPage();
      type(WASH, price);
      await press("Save prices");

      screen.getByText("Enter whole rupiah from 1 to 10,000,000");
      expect(field(WASH).getAttribute("aria-invalid")).toBe("true");
      expect(changes()).toEqual(["Cuci Setrika: Fix this price first"]);
      expect(backend.sent).toEqual([]);

      type(WASH, "8000");
      await press("Save prices");
      expect(backend.sent).toHaveLength(1);
    },
  );

  it("is a new service that is incomplete", async () => {
    await openPage();
    await addService(" ", null, "");
    await press("Save prices");

    screen.getByText("Enter the name of the service");
    screen.getByText("Choose how the service is counted");
    screen.getByText("Enter whole rupiah from 1 to 10,000,000");
    expect(backend.sent).toEqual([]);
  });

  it("is a name that is taken, unless that service stops", async () => {
    await openPage();
    await addService("bed  COVER", /weight/, "9000");
    await press("Save prices");
    screen.getByText("There is already a service with this name");
    expect(backend.sent).toEqual([]);

    await press("Stop offering Bed Cover");
    await press("Save prices");
    expect(backend.sent).toHaveLength(1);
  });

  it("is a price typed before the service was stopped", async () => {
    await openPage();
    type(BED, "nothing");
    await press("Save prices");
    expect(backend.sent).toEqual([]);

    await press("Stop offering Bed Cover");
    await press("Save prices");
    expect(backend.sent).toHaveLength(1);
  });

  it("is anything while disconnected", async () => {
    await openPage();
    type(WASH, "8000");
    act(() => onlineManager.setOnline(false));

    screen.getByText(/Disconnected. Nothing can be saved/);
    screen.getByText("This may be out of date");
    fireEvent.submit(screen.getByRole("form", { name: "Prices" }));
    await settle();
    act(() => onlineManager.setOnline(true));
    await settle();

    expect(backend.sent).toEqual([]);
    expect(field(WASH).value).toBe("8000");
  });
});

describe("prices that someone else changed", () => {
  it("are shown after a refusal, with what was typed kept", async () => {
    await openPage();
    type(WASH, "8000");
    backend.change("wash", 7500);
    await press("Save prices");

    screen.getByText("The prices were not saved");
    screen.getByText("Someone else changed the prices first.");
    screen.getByText(/Pak Hadi set new prices/);
    expect(changes()).toEqual(["Cuci Setrika: Rp7,500 to Rp8,000/kg"]);
    expect(backend.list.version).toBe(2);

    // Nothing is sent before the owner has seen what they would replace.
    fireEvent.submit(screen.getByRole("form", { name: "Prices" }));
    await settle();
    expect(backend.sent).toHaveLength(1);

    await press("I have checked the new prices");
    expect(document.activeElement).toBe(button("Save prices"));
    await press("Save prices");
    expect(backend.sent[1]?.expectedVersion).toBe(2);
    screen.getByText("Prices saved");
  });

  it("are pointed out when they end a service that was being changed", async () => {
    await openPage();
    type(BED, "30000");

    backend.list = {
      ...backend.list,
      version: 2,
      staffName: "Pak Hadi",
      services: backend.list.services.slice(1),
    };

    await refresh();
    screen.getByText(/Pak Hadi set new prices/);

    screen.getByText(
      "Bed Cover: no longer offered, so Rp30,000/piece was dropped",
    );

    await press("I have checked the new prices");
    expect(screen.queryByText(/was dropped/)).toBeNull();
    expect(screen.queryByText("The prices have changed")).toBeNull();
  });

  it("are pointed out while a price is still being typed", async () => {
    await openPage();
    type(WASH, "");
    backend.change("wash", 7500);
    await refresh();
    screen.getByText(/Pak Hadi set new prices/);
    expect(field(WASH).value).toBe("");
  });

  it("are never undone unseen", async () => {
    await openPage();
    type(WASH, "8000");
    backend.change("bed", 30_000);
    await refresh();

    expect(field(BED).value).toBe("30,000");
    screen.getByText(/Pak Hadi set new prices/);
    await press("I have checked the new prices");
    await press("Save prices");

    expect(backend.sent[0]?.prices[0]).toEqual({
      serviceId: "bed",
      amountIdr: 30_000,
    });
  });

  it("need no check when nothing was typed yet", async () => {
    await openPage();
    backend.change("bed", 30_000);
    await refresh();
    type(WASH, "8000");

    expect(screen.queryByText("The prices have changed")).toBeNull();
    await press("Save prices");
    expect(backend.sent[0]?.expectedVersion).toBe(2);
  });
});

describe("a save without a reply", () => {
  it.each<Outcome>(["lost after", "lost before"])(
    "counts once after checking again when it was %s it arrived",
    async (outcome) => {
      backend.outcomes = [outcome, "lost after"];
      await openPage();
      type(WASH, "8000");
      await press("Save prices");

      screen.getByText("Outcome unknown");
      expect(button("Save prices").getAttribute("aria-disabled")).toBe("true");
      expect(field(WASH).matches(":disabled")).toBe(true);
      expect(field(WASH).value).toBe("8000");

      // Even the check can get lost.
      await press("Check again");
      screen.getByText("Outcome unknown");
      await press("Check again");

      screen.getByText("Prices saved");
      expect(document.activeElement).toBe(button("Save prices"));

      expect(new Set(backend.sent.map(({ actionId }) => actionId)).size).toBe(
        1,
      );

      expect(backend.sent).toHaveLength(3);
      expect(backend.list.version).toBe(2);
    },
  );

  it("doesn't look like someone else's change when the prices refresh", async () => {
    backend.outcomes = ["lost after"];
    await openPage();
    await addService("Sprei", /weight/, "9000");
    await press("Save prices");
    await refresh();

    expect(backend.list.version).toBe(2);
    screen.getByText("Outcome unknown");
    expect(changes()).toEqual(["Sprei: new, Rp9,000/kg"]);
    expect(screen.queryByText("The prices have changed")).toBeNull();

    await press("Check again");
    screen.getByText("Prices saved");
    expect(field(/^Sprei/).value).toBe("9,000");
    expect(screen.queryByText("The prices have changed")).toBeNull();
  });

  it("can't be changed until it is checked", async () => {
    backend.outcomes = ["lost before"];
    await openPage();
    await addService("Sprei", /weight/, "9000");
    await press("Save prices");

    fireEvent.click(screen.getByRole("radio", { name: /piece/ }));
    expect(changes()).toEqual(["Sprei: new, Rp9,000/kg"]);

    for (const radio of screen.getAllByRole("radio")) {
      expect(radio.getAttribute("aria-disabled")).toBe("true");
    }
  });

  it("says so when other prices came after it", async () => {
    backend.outcomes = ["lost after"];
    await openPage();
    type(WASH, "8000");
    await press("Save prices");
    backend.change("wash", 9000);
    await press("Check again");

    screen.getByText("Your prices were saved, but no longer count");
    expect(screen.queryByText("Prices saved")).toBeNull();
    expect(field(WASH).value).toBe("9,000");
  });

  it("is not sent again by itself once the connection is back", async () => {
    backend.outcomes = ["lost before", "lost before"];
    await openPage();
    type(WASH, "8000");
    await press("Save prices");
    act(() => onlineManager.setOnline(false));

    // Fails at once instead of waiting for the connection.
    await press("Check again");
    button("Check again");
    const { length } = backend.sent;

    act(() => onlineManager.setOnline(true));
    await settle();
    expect(backend.sent).toHaveLength(length);
    screen.getByText("Outcome unknown");
  });
});

describe("while prices are being saved", () => {
  it("sends them once and keeps the focus", async () => {
    await openPage();

    const open = backend.close();

    type(WASH, "8000");
    field(WASH).focus();

    const form = screen.getByRole("form", { name: "Prices" });

    fireEvent.submit(form);
    await settle();
    fireEvent.submit(form);
    await settle();

    expect(document.activeElement).toBe(button("Save prices"));
    expect(field(WASH).matches(":disabled")).toBe(true);
    open();
    await settle();

    expect(backend.sent).toHaveLength(1);
    expect(document.activeElement).toBe(button("Save prices"));
    screen.getByText("Prices saved");
  });
});

describe("a page that may not show prices", () => {
  it("says why a save was refused", async () => {
    backend.outcomes = ["failed"];
    await openPage();
    type(WASH, "8000");
    await press("Save prices");
    screen.getByText("Refused: FORBIDDEN");
    expect(field(WASH).value).toBe("8000");
  });

  it("removes them once the server refuses them", async () => {
    await openPage();
    backend.loadFailure = 403;
    await refresh();
    screen.getByText("Couldn't load the prices");
    expect(screen.queryByRole("textbox", { name: WASH })).toBeNull();
  });

  it("can try again after a failed load", async () => {
    backend.loadFailure = "no reply";
    await openPage();
    screen.getByText("Couldn't load the prices");

    const open = backend.close();

    await press("Try again");
    screen.getByText("Couldn't load the prices");
    expect(document.activeElement).toBe(button("Trying…"));
    backend.loadFailure = null;
    open();
    await settle();
    expect(field(WASH).value).toBe("7,000");

    expect(document.activeElement).toBe(
      screen.getByRole("region", { name: "Prices" }),
    );
  });

  it("says that it is disconnected instead of loading forever", async () => {
    await openPage();
    cleanup();
    queryClient.removeQueries(priceListQueryOptions());
    onlineManager.setOnline(false);
    await openPage();
    screen.getByText(/Disconnected. This loads once the connection is back/);
    act(() => onlineManager.setOnline(true));
    await settle();
    expect(field(WASH).value).toBe("7,000");
  });

  it("leaves without loading anything for whoever signed in since", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    backend.outcomes = ["someone else"];
    await openPage();
    type(WASH, "8000");

    const loads = backend.loads;

    await press("Save prices");
    expect(document.body.textContent).not.toContain("Cuci Setrika");
    expect(backend.loads).toBe(loads);
  });
});

describe("the link to the prices", () => {
  it.each<[StaffRole[], "shop" | "remote", boolean]>([
    [["owner"], "shop", true],
    [["owner"], "remote", true],
    [["counter", "owner"], "shop", true],
    [["counter"], "shop", false],
    [["processing"], "shop", false],
    [[], "shop", false],
  ])("for %j in context %s is there: %s", async (roles, context, isShown) => {
    backend.roles = roles;
    backend.context = context;
    await openPage();

    expect(screen.queryByRole("link", { name: "Prices" }) !== null).toBe(
      isShown,
    );
  });
});
