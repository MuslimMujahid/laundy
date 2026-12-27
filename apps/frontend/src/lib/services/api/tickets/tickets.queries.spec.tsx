import { onlineManager, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook } from "@testing-library/react";
import { AxiosError } from "axios";
import { afterEach, expect, it, vi } from "vitest";
import { createQueryClient } from "@/lib/query-client";
import { api } from "@/lib/services/api/api";
import type { Ticket } from "./tickets.api";
import {
  hasAction,
  showChangedTicket,
  ticketQueryOptions,
  useCreateTicket,
} from "./tickets.queries";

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
      whatsappUpdates: false,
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

const TICKET: Ticket = {
  id: "ticket-1",
  reference: "W-0001",
  customerName: "Ibu Sari",
  customerPhone: null,
  intakeAt: "2026-12-25T07:00:00.000Z",
  promisedAt: "2099-12-28T07:00:00.000Z",
  timeZone: "Asia/Jakarta",
  totalIdr: 54_000,
  status: "received",
  revision: 1,
  readyAt: null,
  lines: [],
  changes: [
    {
      actionId: "start",
      lineId: "bed",
      kind: "start",
      reason: null,
      staffName: "Ada",
      changedAt: "2026-12-25T07:05:00.000Z",
    },
  ],
  payment: null,
  collection: null,
  holds: [],
  corrections: [],
  discount: null,
  delivery: null,
  fee: null,
  pickup: null,
  deliveryChanges: [],
  trips: [],
  outAt: null,
  cancellation: null,
  recovery: null,
  checks: [],
  messages: [],
};

const LATER = { staffName: "Ibu Rina", reason: "Changed their mind" };

it.each<[string, Ticket]>([
  [
    "correction",
    {
      ...TICKET,
      revision: 2,
      corrections: [
        {
          ...LATER,
          actionId: "newer",
          revision: 2,
          before: { ...TICKET, discountIdr: 0 },
          after: { ...TICKET, discountIdr: 0 },
          lines: [],
          correctedAt: "2026-12-25T07:06:00.000Z",
        },
      ],
    },
  ],
  [
    "cancellation",
    {
      ...TICKET,
      status: "cancelled",
      cancellation: {
        ...LATER,
        actionId: "newer",
        cancelledAt: "2026-12-25T07:06:00.000Z",
        refundMethod: null,
      },
    },
  ],
  [
    "check",
    {
      ...TICKET,
      checks: [
        {
          actionId: "newer",
          result: "as_recorded",
          recordsUntil: "2026-12-25T07:05:10.000Z",
          startedAt: "2026-12-25T07:05:30.000Z",
          staffName: LATER.staffName,
          checkedAt: "2026-12-25T07:06:00.000Z",
        },
      ],
    },
  ],
])("keeps a %s when an older reply arrives late", async (_, newer) => {
  const queryClient = createQueryClient();
  const { queryKey } = ticketQueryOptions("W-0001");

  await showChangedTicket(queryClient, { data: newer });
  await showChangedTicket(queryClient, { data: TICKET });

  expect(queryClient.getQueryData(queryKey)?.data).toBe(newer);
  expect(hasAction(newer, "newer")).toBe(true);
});
