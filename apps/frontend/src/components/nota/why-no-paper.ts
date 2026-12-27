import { t } from "@/lib/i18n";
import type { Ticket } from "@/lib/services/api/tickets/tickets.api";

/** Null if this ticket can be printed. */
export function whyNoPaper({
  cancellation,
  recovery,
}: Pick<Ticket, "cancellation" | "recovery">): string | null {
  if (cancellation) {
    return t(
      "This order was cancelled, so there is nothing to pay or collect.",
    );
  }

  return recovery
    ? t(
        "This ticket came back from a backup. It may have been paid or handed over since, so an owner has to check it first.",
      )
    : null;
}
