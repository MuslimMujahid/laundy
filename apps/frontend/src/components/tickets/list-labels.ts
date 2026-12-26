import type { TicketList } from "@/lib/services/api/tickets/tickets.api";

export const LIST_LABELS: Record<TicketList, { title: string; empty: string }> =
  {
    unfinished: { title: "Unfinished", empty: "No unfinished tickets" },
    overdue: { title: "Overdue", empty: "No overdue tickets" },
    "awaiting-collection": {
      title: "Awaiting collection",
      empty: "No tickets awaiting collection",
    },
    unchecked: {
      title: "Not checked",
      empty: "Every ticket has been checked",
    },
  };
