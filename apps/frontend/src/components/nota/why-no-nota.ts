import type { Ticket } from "@/lib/services/api/tickets/tickets.api";

/** Null if the customer can have a nota of this ticket. */
export function whyNoNota({
  cancellation,
  recovery,
}: Pick<Ticket, "cancellation" | "recovery">): string | null {
  if (cancellation) {
    return "This order was cancelled, so there is nothing to pay or collect.";
  }

  return recovery
    ? "This ticket came back from a backup. It may have been paid or handed over since, so an owner has to check it first."
    : null;
}
