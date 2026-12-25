import type {
  LineChangeKind,
  LineProgress,
  TicketStatus,
} from "@/lib/services/api/tickets/tickets.api";

/** The words for progress, so it never depends on colour alone. */
export const PROGRESS_LABELS: Record<LineProgress, string> = {
  received: "Received",
  in_progress: "In progress",
  ready: "Ready",
};

export const STATUS_LABELS: Record<TicketStatus, string> = {
  ...PROGRESS_LABELS,
  collected: "Collected",
  cancelled: "Cancelled",
};

export const CHANGE_LABELS: Record<LineChangeKind, string> = {
  start: "Started",
  finish: "Finished",
  reopen: "Reopened",
};
