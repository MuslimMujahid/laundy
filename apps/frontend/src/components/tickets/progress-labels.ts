import type {
  LineChangeKind,
  LineProgress,
} from "@/lib/services/api/tickets/tickets.api";

/** The words for progress, so it never depends on colour alone. */
export const PROGRESS_LABELS: Record<LineProgress, string> = {
  received: "Not started",
  in_progress: "In progress",
  ready: "Ready",
};

export const CHANGE_LABELS: Record<LineChangeKind, string> = {
  start: "Started",
  finish: "Finished",
  reopen: "Reopened",
};
