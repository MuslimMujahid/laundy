import { createMemoryHistory, createRouter } from "@tanstack/react-router";
import { screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { createQueryClient } from "@/lib/query-client";
import type { StaffRole } from "@/lib/services/api/shop/shop.api";
import { createFakeApi, ok, shopSession } from "@/lib/testing/fake-api";
import { renderPage } from "@/lib/testing/render-page";
import { routeTree } from "@/routeTree.gen";
import { SettingsForOwner, SettingsFrame } from "./settings-frame";
import { SettingsList } from "./settings-list";

const DETAILS = "GET /shop-details";
const EMPTY = "The nota says nothing about the shop yet.";

const api = createFakeApi();

const signIn = (...roles: StaffRole[]) => {
  api.on["GET /shop-session"] = ok(shopSession({ roles, idleMinutes: null }));
};

beforeEach(() => {
  signIn("owner");
  api.on[DETAILS] = ok({ version: 1 });
});

const openList = () =>
  renderPage(() => (
    <SettingsForOwner>{() => <SettingsList />}</SettingsForOwner>
  ));

const openPage = (address: string) =>
  renderPage(
    () => <SettingsFrame>{() => <h1>One of the pages</h1>}</SettingsFrame>,
    address,
  );

const main = () => within(screen.getByRole("main"));

const linksIn = (links: HTMLElement[]) =>
  links.map((link) => link.getAttribute("href"));

const PAGES = [
  "/settings/shop",
  "/settings/prices",
  "/settings/promos",
  "/settings/delivery",
  "/settings/staff",
  "/settings/computers",
  "/settings/whatsapp",
];

describe("the list of settings", () => {
  it("027 A3: leads to every page, and says what it is for", async () => {
    await openList();
    expect(linksIn(main().getAllByRole("link"))).toEqual(PAGES);

    main().getByRole("link", {
      name: "Prices The services, and what each of them costs",
    });
  });

  it.each([
    [0, true],
    [1, false],
  ])(
    "027 A4: at version %i of the texts it says that they are empty: %s",
    async (version, isEmpty) => {
      api.on[DETAILS] = ok({ version });
      await openList();
      expect(screen.queryByText(EMPTY) !== null).toBe(isEmpty);
    },
  );
});

describe("one page of the settings", () => {
  it.each(PAGES)("027 A6: marks %s in the menu beside it", async (address) => {
    await openPage(address);

    // Hidden here, because the window of a test is narrow.
    const links = within(
      screen.getByRole("navigation", { name: "Settings", hidden: true }),
    ).getAllByRole("link", { hidden: true });

    expect(linksIn(links)).toEqual(PAGES);

    expect(
      linksIn(links.filter((link) => link.ariaCurrent === "page")),
    ).toEqual([address]);

    // Leads back to the list where there is no room for that menu.
    const back = main().getByRole("link", { name: "All settings" });

    expect(back.getAttribute("href")).toBe("/settings");
    expect(back.ariaCurrent).toBeNull();
  });
});

describe("027 A5: someone who isn't an owner", () => {
  it.each([
    ["the list", openList],
    ["a page", () => openPage("/settings/prices")],
  ])("gets neither %s nor what is on it", async (_, open) => {
    signIn("counter", "processing");
    await open();
    screen.getByText("Only the owner can change the settings");
    expect(screen.queryByText("One of the pages")).toBeNull();
    expect(main().queryByRole("link")).toBeNull();
    expect(api.count(DETAILS)).toBe(0);
  });
});

it.each([
  ["/shop-details", "/settings/shop"],
  ["/prices", "/settings/prices"],
  ["/prices/promos", "/settings/promos"],
  ["/prices/delivery", "/settings/delivery"],
  ["/staff", "/settings/staff"],
  ["/computers", "/settings/computers"],
  ["/whatsapp", "/settings/whatsapp"],
])("027 A7: %s from before leads to %s", async (before, now) => {
  const history = createMemoryHistory({ initialEntries: [before] });

  const router = createRouter({
    routeTree,
    history,
    context: { queryClient: createQueryClient() },
  });

  await router.load();
  expect(history.location.pathname).toBe(now);
  // Going back doesn't end up at the old address, which would lead here again.
  expect(history.length).toBe(1);
});
