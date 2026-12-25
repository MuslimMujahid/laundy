import { queryOptions, useMutation } from "@tanstack/react-query";
import {
  changeLineProgress,
  createTicket,
  getAction,
  getTicketByReference,
} from "./tickets.api";

export const ticketQueryKeys = {
  all: ["tickets"] as const,
  byReference: (reference: string) =>
    [...ticketQueryKeys.all, "by-reference", reference] as const,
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
