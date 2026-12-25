import { onlineManager, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook } from "@testing-library/react";
import { AxiosError } from "axios";
import { afterEach, expect, it, vi } from "vitest";
import { createQueryClient } from "@/lib/query-client";
import { api } from "@/lib/services/api/api";
import { useCreateTicket } from "./tickets.queries";

const originalAdapter = api.defaults.adapter;

afterEach(() => {
  api.defaults.adapter = originalAdapter;
  onlineManager.setOnline(true);
});

it("fails a save made while offline instead of sending it on reconnect", async () => {
  const adapter = vi.fn(() =>
    Promise.reject(new AxiosError("Network Error", AxiosError.ERR_NETWORK)),
  );

  api.defaults.adapter = adapter;
  onlineManager.setOnline(false);

  const queryClient = createQueryClient();

  const { result } = renderHook(() => useCreateTicket(), {
    wrapper: ({ children }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    ),
  });

  act(() =>
    result.current.mutate({
      actionId: "action-1",
      membershipId: "ada",
      rateListVersion: 1,
      customerName: "Ibu Sari",
      promisedAt: "2099-12-28T07:00:00.000Z",
      lines: [],
    }),
  );

  await vi.waitFor(() => expect(result.current.isError).toBe(true));
  adapter.mockClear();
  onlineManager.setOnline(true);
  await act(() => new Promise((resolve) => setTimeout(resolve, 50)));
  expect(adapter).not.toHaveBeenCalled();
});
