import type { TicketCheckResult } from "@/lib/services/api/tickets/tickets.api";

export const CHECK_LABELS: Record<TicketCheckResult, string> = {
  as_recorded: "Nothing had changed",
  paid: "Paid since, laundry still here",
  handed_over: "Already picked up, and paid",
};
