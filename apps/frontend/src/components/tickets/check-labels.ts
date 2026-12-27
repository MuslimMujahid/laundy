import { t } from "@/lib/i18n";
import type { TicketCheckResult } from "@/lib/services/api/tickets/tickets.api";

export const CHECK_LABELS: Record<TicketCheckResult, () => string> = {
  as_recorded: () => t("Nothing had changed"),
  paid: () => t("Paid since, laundry still here"),
  handed_over: () => t("Already picked up, and paid"),
};
