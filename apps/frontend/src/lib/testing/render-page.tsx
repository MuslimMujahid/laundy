import { QueryClientProvider } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { createQueryClient } from "@/lib/query-client";
import { settle } from "./settle";

/**
 * Shows a page with everything that the app puts around it. The address only
 * decides which links are those of the current page.
 */
export async function renderPage(page: () => ReactNode, address = "/") {
  const queryClient = createQueryClient();

  queryClient.setDefaultOptions({ queries: { retry: false } });

  const router = createRouter({
    routeTree: createRootRoute({ component: page }),
    history: createMemoryHistory({ initialEntries: [address] }),
  });

  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router as never} />
    </QueryClientProvider>,
  );

  await settle();

  return queryClient;
}

export const button = (name: string | RegExp) =>
  screen.getByRole("button", { name });

export async function press(name: string | RegExp) {
  // Like a real press, which also moves the focus there.
  button(name).focus();
  fireEvent.click(button(name));
  await settle();
}

export const field = (label: string) =>
  screen.getByLabelText<HTMLInputElement>(label);

export function type(label: string, value: string) {
  fireEvent.change(field(label), { target: { value } });
}
