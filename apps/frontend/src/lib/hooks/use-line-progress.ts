import { onlineManager, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  getApiError,
  isOutcomeUnknown,
  toApiError,
} from "@/lib/services/api/api";
import type {
  ChangeLineProgressVariables,
  Ticket,
} from "@/lib/services/api/tickets/tickets.api";
import {
  ticketQueryOptions,
  useChangeLineProgress,
} from "@/lib/services/api/tickets/tickets.queries";

export type ProgressNotice =
  | { kind: "not-saved" }
  | { kind: "line-changed" }
  | { kind: "refused"; message: string };

type Saved = Pick<ChangeLineProgressVariables, "lineId" | "change">;

export type ProgressState =
  | { step: "idle"; saved: Saved | null }
  | { step: "saving"; lineId: string }
  | {
      step: "unknown";
      lineId: string;
      attempt: ChangeLineProgressVariables;
      isChecking: boolean;
    }
  | {
      step: "stopped";
      lineId: string;
      attempt: ChangeLineProgressVariables;
      notice: ProgressNotice;
    };

export type LineChangeRequest = Omit<
  ChangeLineProgressVariables,
  "ticketId" | "actionId" | "membershipId"
>;

function isSameChange(a: LineChangeRequest, b: LineChangeRequest): boolean {
  return (
    a.lineId === b.lineId &&
    a.change === b.change &&
    a.expectedRevision === b.expectedRevision &&
    a.reason === b.reason
  );
}

function hasChange(
  { changes }: Ticket,
  { actionId }: ChangeLineProgressVariables,
): boolean {
  return changes.some((change) => change.actionId === actionId);
}

/**
 * Changes a line at most once, even when the reply is lost.
 *
 * The ticket's history says whether a change went through, by its action ID. If
 * it isn't there, trying the same change again reuses that ID, because the
 * first request may still arrive. The ID isn't stored: after a reload, a late
 * first request and a new attempt expect the same revision, so the backend
 * accepts only one of them.
 */
export function useLineProgress(ticket: Ticket, membershipId: string) {
  const { id: ticketId, reference } = ticket;
  const queryClient = useQueryClient();
  const { mutateAsync: changeLineProgress } = useChangeLineProgress();
  /** The last unconfirmed change of each line, by line ID. */
  const attempts = useRef(new Map<string, ChangeLineProgressVariables>());

  const [ownState, setState] = useState<ProgressState>({
    step: "idle",
    saved: null,
  });

  // Any load of the ticket can bring the answer, not only the one made to check.
  const isInHistory =
    "attempt" in ownState && hasChange(ticket, ownState.attempt);

  const state: ProgressState = isInHistory
    ? { step: "idle", saved: ownState.attempt }
    : ownState;

  /** Loads the ticket again. The page itself shows why if that fails. */
  const reloadTicket = useCallback(async (): Promise<Ticket | null> => {
    const options = ticketQueryOptions(reference);

    // A request already on its way may carry the ticket from before the change.
    await queryClient.cancelQueries({ queryKey: options.queryKey });

    return queryClient.fetchQuery({ ...options, networkMode: "always" }).then(
      ({ data }) => data,
      () => null,
    );
  }, [queryClient, reference]);

  const checkOutcome = useCallback(
    async (attempt: ChangeLineProgressVariables) => {
      const { lineId } = attempt;

      setState({ step: "unknown", lineId, attempt, isChecking: true });

      const latest = await reloadTicket();

      if (!latest) {
        setState({ step: "unknown", lineId, attempt, isChecking: false });
      } else if (hasChange(latest, attempt)) {
        setState({ step: "idle", saved: attempt });
      } else {
        const notice = { kind: "not-saved" } as const;

        setState({ step: "stopped", lineId, attempt, notice });
      }
    },
    [reloadTicket],
  );

  const stuckAttempt =
    state.step === "unknown" && !state.isChecking ? state.attempt : null;

  const checkAgain = useCallback(() => {
    if (stuckAttempt) {
      void checkOutcome(stuckAttempt);
    }
  }, [stuckAttempt, checkOutcome]);

  useEffect(() => {
    if (!stuckAttempt) {
      return;
    }

    return onlineManager.subscribe((isOnline) => {
      if (isOnline) {
        checkAgain();
      }
    });
  }, [stuckAttempt, checkAgain]);

  async function save(request: LineChangeRequest): Promise<void> {
    const { lineId } = request;
    const earlier = attempts.current.get(lineId);

    const attempt =
      earlier && isSameChange(earlier, request)
        ? earlier
        : {
            ...request,
            ticketId,
            membershipId,
            actionId: crypto.randomUUID(),
          };

    attempts.current.set(lineId, attempt);
    setState({ step: "saving", lineId });

    try {
      const response = await changeLineProgress(attempt);
      const { queryKey } = ticketQueryOptions(reference);

      await queryClient.cancelQueries({ queryKey });
      queryClient.setQueryData(queryKey, response);
      setState({ step: "idle", saved: attempt });
    } catch (error) {
      if (isOutcomeUnknown(error)) {
        await checkOutcome(attempt);

        return;
      }

      if (getApiError(error)?.code === "LINE_CHANGED") {
        await reloadTicket();

        const notice = { kind: "line-changed" } as const;

        setState({ step: "stopped", lineId, attempt, notice });

        return;
      }

      const { message } = toApiError(error, "The change was not saved");
      const notice = { kind: "refused", message } as const;

      setState({ step: "stopped", lineId, attempt, notice });
    }
  }

  return { state, save, checkAgain };
}
