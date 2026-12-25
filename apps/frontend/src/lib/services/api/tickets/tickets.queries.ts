import { queryOptions, useMutation } from "@tanstack/react-query";
import { createTicket, getAction, getTicketByReference } from "./tickets.api";

export const ticketQueryKeys = {
  all: ["tickets"] as const,
  byReference: (reference: string) =>
    [...ticketQueryKeys.all, "by-reference", reference] as const,
  action: (actionId: string) =>
    [...ticketQueryKeys.all, "action", actionId] as const,
};

export const ticketQueryOptions = (reference: string) =>
  queryOptions({
    queryKey: ticketQueryKeys.byReference(reference),
    queryFn: () => getTicketByReference(reference),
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
 * Sends one save, once. By default TanStack Query holds a mutation made while
 * offline and sends it on reconnect, but staff must never have a queued save.
 */
export function useCreateTicket() {
  return useMutation({
    mutationFn: createTicket,
    networkMode: "always",
    retry: false,
  });
}
