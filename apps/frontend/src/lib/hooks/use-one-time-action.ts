import { onlineManager, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";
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
  showChangedTicket,
  ticketQueryOptions,
} from "@/lib/services/api/tickets/tickets.queries";
import {
  clearPendingTicketAction,
  readPendingTicketAction,
  writePendingTicketAction,
  type OneTimeAction,
} from "@/lib/services/pending-ticket-action";

export type OneTimeActionNotice =
  | { kind: "not-recorded" }
  | { kind: "refused"; code: string | null; message: string };

export type OneTimeActionState =
  | { step: "idle"; notice: OneTimeActionNotice | null }
  | { step: "sending" }
  | { step: "unknown"; isChecking: boolean };

type OneTimeActionOptions = {
  action: OneTimeAction;
  shopId: string;
  ticket: Ticket;
  /** Whether the ticket shows that this has happened, whoever did it. */
  isDone: boolean;
  send: (actionId: string) => Promise<ApiResponse<Ticket>>;
};

const IDLE = { step: "idle", notice: null } as const;

/**
 * Does something that may happen only once per ticket, even when the reply is
 * lost.
 *
 * The action ID is kept until the page has shown the result or a refusal. A lookup that finds nothing keeps it too, because the first request
 * may still be on its way.
 */
export function useOneTimeAction({
  action,
  shopId,
  ticket: { id: ticketId, reference },
  isDone,
  send,
}: OneTimeActionOptions) {
  const queryClient = useQueryClient();
  const isSending = useRef(false);
  const isOnPage = useRef(true);

  const [state, setState] = useState<OneTimeActionState>(() =>
    !isDone && readPendingTicketAction(action, ticketId)
      ? { step: "unknown", isChecking: true }
      : IDLE,
  );

  useEffect(() => {
    isOnPage.current = true;

    return () => {
      isOnPage.current = false;
    };
  }, []);

  // In an effect, so the ID is only dropped once staff can see the result.
  useEffect(() => {
    if (isDone) {
      clearPendingTicketAction(action, ticketId);
    }
  }, [action, ticketId, isDone]);

  const showTicket = useCallback(
    async (response: ApiResponse<Ticket>): Promise<void> => {
      await showChangedTicket(queryClient, response);
      setState(IDLE);
    },
    [queryClient],
  );

  /** Loads the ticket again. The page itself shows why if that fails. */
  const reloadTicket = useCallback(async (): Promise<void> => {
    const options = ticketQueryOptions(reference);

    await queryClient.cancelQueries({ queryKey: options.queryKey });

    await queryClient
      .fetchQuery({ ...options, networkMode: "always" })
      .catch(() => null);
  }, [queryClient, reference]);

  const lookUp = useCallback(
    (actionId: string): Promise<void> =>
      queryClient.fetchQuery(actionQueryOptions(actionId)).then(
        ({ data }) => showTicket({ data: data.ticket }),
        async (error: unknown) => {
          if (getApiError(error)?.code !== "NOT_FOUND") {
            setState({ step: "unknown", isChecking: false });

            return;
          }

          // A colleague may have done it in the meantime.
          await reloadTicket();
          setState({ step: "idle", notice: { kind: "not-recorded" } });
        },
      ),
    [queryClient, showTicket, reloadTicket],
  );

  const checkAgain = useCallback(() => {
    const pendingId = readPendingTicketAction(action, ticketId);

    if (pendingId) {
      setState({ step: "unknown", isChecking: true });
      void lookUp(pendingId);
    }
  }, [action, ticketId, lookUp]);

  // A pending ID at the start means the page was left before the result.
  useEffect(() => {
    const pendingId = readPendingTicketAction(action, ticketId);

    if (pendingId) {
      void lookUp(pendingId);
    }
  }, [action, ticketId, lookUp]);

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
    if (isSending.current || state.step !== "idle") {
      return;
    }

    isSending.current = true;

    const actionId =
      readPendingTicketAction(action, ticketId) ?? crypto.randomUUID();

    // Stored first: without it, a reload during the request would lose the ID.
    writePendingTicketAction(action, {
      shopId,
      ticketId,
      reference,
      actionId,
    });

    setState({ step: "sending" });

    try {
      await showTicket(await send(actionId));
    } catch (error) {
      if (isOutcomeUnknown(error)) {
        setState({ step: "unknown", isChecking: true });
        await lookUp(actionId);

        return;
      }

      // Someone who left the page must still find out about this.
      if (isOnPage.current) {
        clearPendingTicketAction(action, ticketId);
      }

      const { message } = toApiError(error, "Please try again");
      const code = getApiError(error)?.code ?? null;

      // The ticket isn't in the state that the page showed.
      if (getErrorStatus(error) === 409 && code !== "SESSION_CHANGED") {
        await reloadTicket();
      }

      setState({ step: "idle", notice: { kind: "refused", code, message } });
    } finally {
      isSending.current = false;
    }
  }

  return { state, run, checkAgain };
}
