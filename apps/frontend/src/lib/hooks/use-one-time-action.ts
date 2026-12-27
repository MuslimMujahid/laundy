import { onlineManager, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";
import { t } from "@/lib/i18n";
import {
  getApiError,
  getErrorStatus,
  isOutcomeUnknown,
  toApiError,
} from "@/lib/services/api/api";
import type { ApiResponse } from "@/lib/services/api/api.types";
import type { Ticket } from "@/lib/services/api/tickets/tickets.api";
import {
  actionQueryOptions,
  lastChangeTime,
  showChangedTicket,
  ticketQueryOptions,
} from "@/lib/services/api/tickets/tickets.queries";
import {
  clearPendingTicketAction,
  readPendingTicketAction,
  writePendingTicketAction,
  type OneTimeAction,
} from "@/lib/services/pending-ticket-action";

/** What became of the last attempt on this page. */
export type OneTimeActionOutcome =
  | { kind: "accepted" }
  /** It had been recorded, but its reply was lost. */
  | { kind: "found" }
  /** Another attempt was recorded instead, here or elsewhere. */
  | { kind: "someone-else" }
  | { kind: "not-recorded" }
  | { kind: "refused"; message: string };

type OwnState =
  | { step: "idle"; actionId: null; outcome: null }
  | {
      step: "settled";
      actionId: string;
      outcome: OneTimeActionOutcome;
      /** When the ticket had last changed. */
      ticketTime: number;
    }
  | { step: "sending"; actionId: string }
  | { step: "unknown"; actionId: string; isChecking: boolean };

export type OneTimeActionState =
  | { step: "ready"; outcome: OneTimeActionOutcome | null }
  | { step: "sending" }
  | { step: "unknown"; isChecking: boolean };

type OneTimeActionOptions = {
  action: OneTimeAction;
  shopId: string;
  ticket: Ticket;
  /** Whether this person does this here. Otherwise nothing is looked up. */
  isActive: boolean;
  /** The action ID that the ticket shows as recorded, whoever sent it. */
  recordedId: string | null;
  /**
   * Those that were recorded and are over, such as a trip that ended. After
   * that, the ticket can go out once more.
   */
  endedIds?: string[];
  /** A repeat of a request that had already counted is marked as one. */
  send: (
    actionId: string,
  ) => Promise<ApiResponse<Ticket & { isRepeat?: boolean }>>;
};

const ALREADY_RECORDED: Record<OneTimeAction, string> = {
  payment: "ALREADY_PAID",
  collection: "ALREADY_COLLECTED",
  departure: "OUT_FOR_DELIVERY",
};

const NONE: string[] = [];

/**
 * Any load of the ticket can bring the answer, not only the one made to check.
 * A refusal no longer applies once the ticket has changed.
 */
function toState(
  own: OwnState,
  recordedId: string | null,
  ticketTime: number,
): OneTimeActionState {
  if (own.step === "sending") {
    return { step: "sending" };
  }

  const isAccepted = own.step === "settled" && own.outcome.kind === "accepted";

  if (recordedId !== null && own.actionId !== null && !isAccepted) {
    const kind = recordedId === own.actionId ? "found" : "someone-else";

    return { step: "ready", outcome: { kind } };
  }

  if (own.step === "unknown") {
    return { step: "unknown", isChecking: own.isChecking };
  }

  // What someone else did instead can also be over.
  const isOutdated =
    own.step === "settled" &&
    (own.outcome.kind === "refused" || own.outcome.kind === "someone-else") &&
    own.ticketTime !== ticketTime;

  return { step: "ready", outcome: isOutdated ? null : own.outcome };
}

/**
 * Does something that may happen only once per ticket, even when the reply is
 * lost.
 *
 * The action ID is kept until the page has shown the result or a refusal. A
 * lookup that finds nothing keeps it too, because the first request may still
 * be on its way.
 */
export function useOneTimeAction({
  action,
  shopId,
  ticket,
  isActive,
  recordedId,
  endedIds = NONE,
  send,
}: OneTimeActionOptions) {
  const { id: ticketId, reference } = ticket;
  const queryClient = useQueryClient();
  const isSending = useRef(false);
  const isOnPage = useRef(true);

  const [lastOwn, setOwn] = useState<OwnState>(() => {
    const actionId = isActive
      ? readPendingTicketAction(action, ticketId)
      : null;

    return actionId
      ? { step: "unknown", actionId, isChecking: true }
      : { step: "idle", actionId: null, outcome: null };
  });

  const own: OwnState =
    lastOwn.actionId !== null &&
    lastOwn.step !== "sending" &&
    endedIds.includes(lastOwn.actionId)
      ? { step: "idle", actionId: null, outcome: null }
      : lastOwn;

  const state = toState(own, recordedId, lastChangeTime(ticket));

  useEffect(() => {
    isOnPage.current = true;

    return () => {
      isOnPage.current = false;
    };
  }, []);

  // Nothing sent earlier can still be recorded on a cancelled ticket.
  const isDecided =
    recordedId !== null ||
    ticket.cancellation !== null ||
    (lastOwn.actionId !== null && endedIds.includes(lastOwn.actionId));

  // In an effect, so the ID is only dropped once staff can see the result.
  useEffect(() => {
    if (isActive && isDecided) {
      clearPendingTicketAction(action, ticketId);
    }
  }, [action, ticketId, isActive, isDecided]);

  /** Loads the ticket again. The page itself shows why if that fails. */
  const reloadTicket = useCallback(async (): Promise<void> => {
    const options = ticketQueryOptions(reference);

    await queryClient.cancelQueries({ queryKey: options.queryKey });

    await queryClient
      .fetchQuery({ ...options, networkMode: "always" })
      .catch(() => null);
  }, [queryClient, reference]);

  /** Call after the ticket was loaded again, so that both belong together. */
  const settle = useCallback(
    (actionId: string, outcome: OneTimeActionOutcome) => {
      const { queryKey } = ticketQueryOptions(reference);
      const shown = queryClient.getQueryData(queryKey)?.data;

      setOwn({
        step: "settled",
        actionId,
        outcome,
        ticketTime: shown ? lastChangeTime(shown) : 0,
      });
    },
    [queryClient, reference],
  );

  const lookUp = useCallback(
    (actionId: string): Promise<void> =>
      queryClient.fetchQuery(actionQueryOptions(actionId)).then(
        async ({ data }) => {
          await showChangedTicket(queryClient, { data: data.ticket });
          settle(actionId, { kind: "found" });
        },
        async (error: unknown) => {
          if (getApiError(error)?.code !== "NOT_FOUND") {
            setOwn({ step: "unknown", actionId, isChecking: false });

            return;
          }

          // A colleague may have done it in the meantime.
          await reloadTicket();

          settle(actionId, { kind: "not-recorded" });
        },
      ),
    [queryClient, reloadTicket, settle],
  );

  const checkAgain = useCallback(() => {
    const actionId = readPendingTicketAction(action, ticketId);

    if (actionId) {
      setOwn({ step: "unknown", actionId, isChecking: true });
      void lookUp(actionId);
    }
  }, [action, ticketId, lookUp]);

  // A pending ID at the start means the page was left before the result.
  useEffect(() => {
    const actionId = isActive
      ? readPendingTicketAction(action, ticketId)
      : null;

    if (actionId) {
      void lookUp(actionId);
    }
  }, [action, ticketId, isActive, lookUp]);

  const isStuck = state.step === "unknown" && !state.isChecking;

  useEffect(() => {
    if (!isStuck) {
      return;
    }

    return onlineManager.subscribe((isOnline) => {
      if (isOnline) {
        checkAgain();
      }
    });
  }, [isStuck, checkAgain]);

  async function run(): Promise<void> {
    if (isSending.current || state.step !== "ready") {
      return;
    }

    isSending.current = true;

    const pendingId = readPendingTicketAction(action, ticketId);

    const actionId =
      pendingId !== null && !endedIds.includes(pendingId)
        ? pendingId
        : crypto.randomUUID();

    // Stored first: without it, a reload during the request would lose the ID.
    writePendingTicketAction(action, {
      shopId,
      ticketId,
      reference,
      actionId,
    });

    setOwn({ step: "sending", actionId });

    try {
      const { isRepeat, ...changed } = (await send(actionId)).data;

      await showChangedTicket(queryClient, { data: changed });
      settle(actionId, { kind: isRepeat ? "found" : "accepted" });
    } catch (error) {
      if (isOutcomeUnknown(error)) {
        setOwn({ step: "unknown", actionId, isChecking: true });
        await lookUp(actionId);

        return;
      }

      // Someone who left the page must still find out about this.
      if (isOnPage.current) {
        clearPendingTicketAction(action, ticketId);
      }

      const code = getApiError(error)?.code;
      const status = getErrorStatus(error);

      // The ticket isn't in the state that the page showed. A 400 means that
      // its total was corrected.
      if ((status === 409 && code !== "SESSION_CHANGED") || status === 400) {
        await reloadTicket();
      }

      const outcome: OneTimeActionOutcome =
        code === ALREADY_RECORDED[action]
          ? { kind: "someone-else" }
          : {
              kind: "refused",
              message: toApiError(error, t("Please try again")).message,
            };

      settle(actionId, outcome);
    } finally {
      isSending.current = false;
    }
  }

  return { state, run, checkAgain };
}
