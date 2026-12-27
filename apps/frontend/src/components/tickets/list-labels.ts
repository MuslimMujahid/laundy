import { t } from "@/lib/i18n";
import type { TicketList } from "@/lib/services/api/tickets/tickets.api";

export const LIST_LABELS: Record<
  TicketList,
  { title: () => string; empty: () => string }
> = {
  unfinished: {
    title: () => t("Unfinished"),
    empty: () => t("No unfinished tickets"),
  },
  overdue: {
    title: () => t("Overdue"),
    empty: () => t("No overdue tickets"),
  },
  "awaiting-collection": {
    title: () => t("Awaiting collection"),
    empty: () => t("No tickets awaiting collection"),
  },
  unchecked: {
    title: () => t("Not checked"),
    empty: () => t("Every ticket has been checked"),
  },
};
