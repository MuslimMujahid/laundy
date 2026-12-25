import {
  infiniteQueryOptions,
  queryOptions,
  useMutation,
  type QueryClient,
} from "@tanstack/react-query";
import type { ApiResponse } from "@/lib/services/api/api.types";
import {
  changeLineProgress,
  confirmCollection,
  createTicket,
  getAction,
  getTicketByReference,
  getTicketList,
  recordPayment,
  searchTickets,
  type TicketListVariables,
  type Ticket,
  type TicketSearchVariables,
} from "./tickets.api";

export const ticketQueryKeys = {
  all: ["tickets"] as const,
  byReference: (reference: string) =>
    [...ticketQueryKeys.all, "by-reference", reference] as const,
  list: (variables: TicketListVariables) =>
    [...ticketQueryKeys.all, "list", variables] as const,
  search: (variables: TicketSearchVariables) =>
    [...ticketQueryKeys.all, "search", variables] as const,
  action: (actionId: string) =>
    [...ticketQueryKeys.all, "action", actionId] as const,
};

/** The backend ignores letter case and spaces, so one ticket has one key. */
export const ticketQueryOptions = (typedReference: string) => {
  const reference = typedReference.trim().toUpperCase();

  return queryOptions({
    queryKey: ticketQueryKeys.byReference(reference),
    queryFn: () => getTicketByReference(reference),
  });
};

/** Changes to a ticket always have increasing times. */
export function lastChangeTime(ticket: Ticket): number {
  const { intakeAt, changes, payment, collection } = ticket;

  return Math.max(
    ...[
      intakeAt,
      changes[0]?.changedAt,
      payment?.recordedAt,
      collection?.collectedAt,
    ]
      .filter((time) => time !== undefined)
      .map((time) => Date.parse(time)),
  );
}

/**
 * Shows a ticket that came back from a change. Replies to two changes can
 * arrive in the wrong order, and the older one must not undo the newer.
 */
export async function showChangedTicket(
  queryClient: QueryClient,
  response: ApiResponse<Ticket>,
): Promise<void> {
  const { queryKey } = ticketQueryOptions(response.data.reference);

  // A request already on its way may carry the ticket from before the change.
  await queryClient.cancelQueries({ queryKey });

  queryClient.setQueryData(queryKey, (shown) =>
    shown && lastChangeTime(shown.data) > lastChangeTime(response.data)
      ? shown
      : response,
  );
}

/** A promise can pass while a list stays open, and only the server decides that. */
const REFRESH_EVERY_MINUTE = { refetchInterval: 60_000 } as const;

export const ticketListQueryOptions = (variables: TicketListVariables) =>
  infiniteQueryOptions({
    queryKey: ticketQueryKeys.list(variables),
    // Pages can load at different times, so each keeps its own.
    queryFn: async ({ pageParam }) => ({
      ...(await getTicketList(variables, pageParam)),
      confirmedAt: Date.now(),
    }),
    initialPageParam: 0,
    getNextPageParam: ({ pagination: { offset, limit, total } }) =>
      offset + limit < total ? offset + limit : undefined,
    ...REFRESH_EVERY_MINUTE,
  });

/** Dropped as soon as it isn't shown, so no search text stays in memory. */
export const ticketSearchQueryOptions = (variables: TicketSearchVariables) =>
  queryOptions({
    queryKey: ticketQueryKeys.search(variables),
    queryFn: () => searchTickets(variables),
    gcTime: 0,
    ...REFRESH_EVERY_MINUTE,
  });

/** Answers whether an earlier save went through. */
export const actionQueryOptions = (actionId: string) =>
  queryOptions({
    queryKey: ticketQueryKeys.action(actionId),
    queryFn: () => getAction(actionId),
    networkMode: "always",
    gcTime: 0,
  });

/**
 * Sends a change once. By default TanStack Query holds a mutation made while
 * offline and sends it on reconnect, but staff must never have a queued change.
 */
const SEND_ONCE = { networkMode: "always", retry: false } as const;

export function useCreateTicket() {
  return useMutation({ mutationFn: createTicket, ...SEND_ONCE });
}

export function useChangeLineProgress() {
  return useMutation({ mutationFn: changeLineProgress, ...SEND_ONCE });
}

export function useRecordPayment() {
  return useMutation({ mutationFn: recordPayment, ...SEND_ONCE });
}

export function useConfirmCollection() {
  return useMutation({ mutationFn: confirmCollection, ...SEND_ONCE });
}
