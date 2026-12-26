import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { fireEvent, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, vi } from "vitest";

const region = (name: string) => within(screen.getByRole("region", { name }));

/** The button beside a service. The next step above it can be the same one. */
export const serviceButton = (name: string) =>
  region("Services").getByRole("button", { name });

/** One of the three answers at the top, such as "Yes. Both services are done". */
export function answerTo(question: string): string {
  const term = region("What to do").getByText(question);

  return [...(term.parentElement?.querySelectorAll("dd") ?? [])]
    .map(({ textContent }) => textContent?.trim())
    .join(". ");
}

export const openHistory = () =>
  fireEvent.click(screen.getByRole("button", { name: /^History/ }));

/** Stands still at 14:30 at the shop, because pages say "today". */
export function stopClock(now = "2026-12-25T07:30:00.000Z") {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date(now) });
  });

  afterEach(() => {
    vi.useRealTimers();
  });
}

/** Puts a page where its links work. */
export function inRouter(page: ReactNode) {
  const router = createRouter({
    routeTree: createRootRoute({ component: () => page }),
    history: createMemoryHistory(),
  });

  return <RouterProvider router={router as never} />;
}

/** Promises another time than the usual ones, on a day such as "30 December". */
export function promise(day: string, time: string) {
  fireEvent.click(screen.getByRole("radio", { name: "Other time" }));
  fireEvent.click(screen.getByRole("radio", { name: new RegExp(` ${day} `) }));
  fireEvent.change(screen.getByLabelText("Time"), { target: { value: time } });
}
