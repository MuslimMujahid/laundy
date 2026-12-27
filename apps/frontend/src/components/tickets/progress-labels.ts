import { t } from "@/lib/i18n";
import type {
  LineChangeKind,
  LineProgress,
} from "@/lib/services/api/tickets/tickets.api";

/** The words for progress, so it never depends on colour alone. */
export const PROGRESS_LABELS: Record<LineProgress, () => string> = {
  received: () => t("Not started"),
  in_progress: () => t("In progress"),
  ready: () => t("Ready"),
};

/** What was done to a service, such as "Started Cuci Setrika". */
export const describeChange: Record<
  LineChangeKind,
  (service: string) => string
> = {
  start: (service) => t("Started {service}", { service }),
  finish: (service) => t("Finished {service}", { service }),
  reopen: (service) => t("Reopened {service}", { service }),
};
