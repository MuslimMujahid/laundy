import {
  infiniteQueryOptions,
  queryOptions,
  useMutation,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query";
import type { ApiResponse } from "@/lib/services/api/api.types";
import {
  cancelTicket,
  changeDelivery,
  changeLineProgress,
  checkTicket,
  confirmCollection,
  correctTicket,
  createTicket,
  depart,
  endTrip,
  getAction,
  getTicketByReference,
  getTicketCounts,
  getTicketList,
  openHold,
  recordPayment,
  resolveHold,
  searchTickets,
  type TicketListVariables,
  type Ticket,
  type TicketSearchVariables,
} from "./tickets.api";
import { refreshPickups } from "@/lib/services/api/pickups/pickups.queries";
import { shopSessionQueryOptions } from "@/lib/services/api/shop/shop.queries";

export const ticketQueryKeys = {
  all: ["tickets"] as const,
  byReference: (reference: string) =>
    [...ticketQueryKeys.all, "by-reference", reference] as const,
  list: (variables: TicketListVariables) =>
    [...ticketQueryKeys.all, "list", variables] as const,
  counts: (membershipId: string) =>
    [...ticketQueryKeys.all, "counts", membershipId] as const,
  search: (variables: TicketSearchVariables) =>
    [...ticketQueryKeys.all, "search", variables] as const,
  /** What this person looks for, not what was found. */
  searchText: (membershipId: string) =>
    [...ticketQueryKeys.all, "search-text", membershipId] as const,
  action: (actionId: string) =>
    [...ticketQueryKeys.all, "action", actionId] as const,
};

/** The backend ignores letter case and spaces, so one ticket has one key. */
export const ticketQueryOptions = (typedReference: string) => {
  const reference = typedReference.trim().toUpperCase();

  return queryOptions({
    queryKey: ticketQueryKeys.byReference(reference),
    queryFn: () => getTicketByReference(reference),
    // A message is sent right after the change that it is about.
    refetchInterval: ({ state }) =>
      state.data?.data.messages.some((message) => message.state === "waiting")
        ? 10_000
        : false,
  });
};

/** Everything recorded on a ticket after its intake, in no fixed order. */
function toActions({
  changes,
  payment,
  collection,
  holds,
  corrections,
  cancellation,
  checks,
  deliveryChanges,
  trips,
}: Ticket): { actionId: string; at: string }[] {
  const resolutions = holds
    .map(({ resolution }) => resolution)
    .filter((resolution) => resolution !== null);

  return [
    ...changes.map(({ actionId, changedAt }) => ({ actionId, at: changedAt })),
    ...holds.map(({ actionId, openedAt }) => ({ actionId, at: openedAt })),
    ...resolutions.map(({ actionId, resolvedAt }) => ({
      actionId,
      at: resolvedAt,
    })),
    ...deliveryChanges.map(({ actionId, changedAt }) => ({
      actionId,
      at: changedAt,
    })),
    ...trips.flatMap(({ actionId, departedAt, outcome }) => [
      { actionId, at: departedAt },
      ...(outcome ? [{ actionId: outcome.actionId, at: outcome.endedAt }] : []),
    ]),
    ...checks.map(({ actionId, checkedAt }) => ({ actionId, at: checkedAt })),
    ...corrections.map(({ actionId, correctedAt }) => ({
      actionId,
      at: correctedAt,
    })),
    ...(payment
      ? [{ actionId: payment.actionId, at: payment.recordedAt }]
      : []),
    ...(collection
      ? [{ actionId: collection.actionId, at: collection.collectedAt }]
      : []),
    ...(cancellation
      ? [{ actionId: cancellation.actionId, at: cancellation.cancelledAt }]
      : []),
  ];
}

/** Whether the change with this ID went through. */
export function hasAction(ticket: Ticket, actionId: string): boolean {
  return toActions(ticket).some((action) => action.actionId === actionId);
}

/** Changes to a ticket always have increasing times. */
export function lastChangeTime(ticket: Ticket): number {
  return Math.max(
    Date.parse(ticket.intakeAt),
    ...toActions(ticket).map(({ at }) => Date.parse(at)),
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

  void refreshTicketLists(queryClient);
}

/** Loads the lists and results that are on the page again. */
export async function refreshTicketLists(
  queryClient: QueryClient,
): Promise<void> {
  await Promise.all(
    ["list", "counts", "search"].map((kind) =>
      queryClient.invalidateQueries({
        queryKey: [...ticketQueryKeys.all, kind],
      }),
    ),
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

export const ticketCountsQueryOptions = (membershipId: string) =>
  queryOptions({
    queryKey: ticketQueryKeys.counts(membershipId),
    queryFn: () => getTicketCounts({ membershipId }),
    ...REFRESH_EVERY_MINUTE,
  });

/** Dropped as soon as it isn't shown, so no old results stay in memory. */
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
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: createTicket,
    ...SEND_ONCE,
    // Also after a refusal, which can mean that a colleague was first.
    onSettled: (_, __, { pickup }) => {
      if (pickup) {
        void refreshPickups(queryClient);
      }
    },
  });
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

export function useChangeDelivery() {
  return useMutation({ mutationFn: changeDelivery, ...SEND_ONCE });
}

export function useDepart() {
  return useMutation({ mutationFn: depart, ...SEND_ONCE });
}

export function useEndTrip() {
  return useMutation({ mutationFn: endTrip, ...SEND_ONCE });
}

export function useOpenHold() {
  return useMutation({ mutationFn: openHold, ...SEND_ONCE });
}

export function useResolveHold() {
  return useMutation({ mutationFn: resolveHold, ...SEND_ONCE });
}

export function useCorrectTicket() {
  return useMutation({ mutationFn: correctTicket, ...SEND_ONCE });
}

export function useCheckTicket() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: checkTicket,
    ...SEND_ONCE,
    // After the last one, the shop has nothing left to say about the backup.
    onSuccess: () =>
      void queryClient.invalidateQueries(shopSessionQueryOptions()),
  });
}

export function useCancelTicket() {
  return useMutation({ mutationFn: cancelTicket, ...SEND_ONCE });
}
