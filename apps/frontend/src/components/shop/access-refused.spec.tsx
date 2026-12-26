import { screen } from "@testing-library/react";
import { expect, it } from "vitest";
import {
  ok,
  refused,
  shopSession,
  createFakeApi,
} from "@/lib/testing/fake-api";
import { renderPage } from "@/lib/testing/render-page";
import { ShopLayout } from "./shop-layout";

const api = createFakeApi();

const openPage = () =>
  renderPage(() => <ShopLayout>{() => <p>Shop data</p>}</ShopLayout>);

it.each([
  ["COMPUTER_NOT_REGISTERED", "This isn't a computer of the shop"],
  ["SECOND_FACTOR_REQUIRED", "A password isn't enough here"],
  ["NOT_A_MEMBER", "No shop access"],
  ["FORBIDDEN", "No shop access"],
])("says what to do about %s", async (code, title) => {
  api.on["GET /shop-session"] = refused(403, code);
  api.on["GET /second-factor"] = ok({ isOn: false, setUp: "allowed" });
  await openPage();
  screen.getByText(title);
  expect(document.body.textContent).not.toContain("Shop data");

  expect(screen.queryByLabelText("Your password") !== null).toBe(
    code === "SECOND_FACTOR_REQUIRED",
  );
});

it.each([
  [false, "Set up two-step sign-in"],
  [true, "Two-step sign-in"],
])("shows owners their links (with a code: %s)", async (secondFactor, name) => {
  api.on["GET /shop-session"] = ok(
    shopSession({ idleMinutes: null, secondFactor }),
  );

  await openPage();

  expect(screen.getByRole("link", { name }).getAttribute("href")).toBe(
    "/two-step",
  );

  screen.getByRole("link", { name: "Computers" });
});

it("shows employees neither", async () => {
  api.on["GET /shop-session"] = ok(
    shopSession({ idleMinutes: null, roles: ["counter", "processing"] }),
  );

  await openPage();
  screen.getByRole("link", { name: "Tickets" });
  expect(screen.queryByRole("link", { name: "Computers" })).toBeNull();
  expect(screen.queryByRole("link", { name: /wo-step/ })).toBeNull();
});
