import { QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { AxiosError, type InternalAxiosRequestConfig } from "axios";
import { afterEach, beforeEach, expect, it } from "vitest";
import { createQueryClient } from "@/lib/query-client";
import { api } from "@/lib/services/api/api";
import { settle } from "@/lib/testing/settle";
import { SetPassword } from "./set-password";

const originalAdapter = api.defaults.adapter;
/** The answer to each attempt. Later ones succeed. */
let replies: (number | "no reply")[];
let sent: unknown[];

beforeEach(() => {
  replies = [];
  sent = [];

  api.defaults.adapter = (config: InternalAxiosRequestConfig) => {
    const status = replies.shift() ?? 200;

    sent.push({ url: config.url, ...JSON.parse(config.data as string) });

    if (status === "no reply") {
      return Promise.reject(
        new AxiosError("Network Error", AxiosError.ERR_NETWORK, config),
      );
    }

    const response = {
      status,
      data: status === 200 ? { status: true } : { code: "INVALID_TOKEN" },
      statusText: "",
      headers: {},
      config,
    };

    return status === 200
      ? Promise.resolve(response)
      : Promise.reject(
          new AxiosError("Failed", undefined, config, undefined, response),
        );
  };
});

afterEach(() => {
  api.defaults.adapter = originalAdapter;
  window.history.replaceState(null, "", "/");
});

async function openPage(hash: string) {
  window.history.replaceState(null, "", `/set-password${hash}`);

  render(
    <QueryClientProvider client={createQueryClient()}>
      <SetPassword />
    </QueryClientProvider>,
  );

  await settle();
}

const field = (label: string) => screen.getByLabelText<HTMLInputElement>(label);

async function save(password: string, repeated = password) {
  fireEvent.change(field("New password"), { target: { value: password } });

  fireEvent.change(field("The same password again"), {
    target: { value: repeated },
  });

  fireEvent.click(screen.getByRole("button", { name: "Save password" }));
  await settle();
}

it("saves the password with the token from the link", async () => {
  await openPage("#token=abc_-1");
  expect(field("New password").type).toBe("password");
  await save("correct-horse");

  expect(sent).toEqual([
    {
      url: "/api/auth/reset-password",
      token: "abc_-1",
      newPassword: "correct-horse",
    },
  ]);

  screen.getByText("Your password was saved");

  expect(
    screen.getByRole("link", { name: "Sign in" }).getAttribute("href"),
  ).toBe("/sign-in");

  expect(document.activeElement).toBe(screen.getByRole("status"));

  expect(document.querySelector("input")).toBeNull();
});

it("takes the token out of the address bar at once", async () => {
  const before = window.history.length;

  await openPage("#token=abc");
  expect(window.location.href).not.toContain("abc");
  expect(window.location.pathname).toBe("/set-password");
  expect(window.history.length).toBe(before);
});

it("uses the newest link that is opened in the same tab", async () => {
  await openPage("#token=first");
  replies = [400];
  await save("correct-horse");
  screen.getByText("This link doesn't work any more");

  await act(async () => {
    window.location.hash = "#token=second";
    await new Promise((resolve) => setTimeout(resolve, 20));
  });

  await save("correct-horse");
  expect(sent).toMatchObject([{ token: "first" }, { token: "second" }]);
  screen.getByText("Your password was saved");
});

it.each(["", "#token=", "#other=1"])(
  "asks for the whole link when opened with %j",
  async (hash) => {
    await openPage(hash);
    screen.getByText("Open your link again");
    expect(document.querySelector("form")).toBeNull();
  },
);

it.each([
  ["short", "short", "Use at least 8 characters"],
  ["x".repeat(129), "x".repeat(129), "Use at most 128 characters"],
  ["correct-horse", "correct-house", "This isn't the same password"],
])("refuses %s and %s", async (password, repeated, message) => {
  await openPage("#token=abc");
  await save(password, repeated);

  expect(
    screen.getAllByRole("alert").map((alert) => alert.textContent),
  ).toEqual([message]);

  expect(sent).toEqual([]);
});

it("explains a link that was used, replaced or is too old", async () => {
  replies = [400];
  await openPage("#token=abc");
  await save("correct-horse");
  screen.getByText("This link doesn't work any more");
  screen.getByText(/ask the owner for a new link/);
  expect(document.querySelector("form")).toBeNull();
});

it("keeps the password to try again when the reply was lost", async () => {
  replies = ["no reply"];
  await openPage("#token=abc");
  await save("correct-horse");
  screen.getByText("It isn't clear whether this was saved");
  expect(field("New password").value).toBe("correct-horse");
  await save("correct-horse");
  screen.getByText("Your password was saved");
});
