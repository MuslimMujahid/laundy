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
  hasAction,
  lastChangeTime,
  showChangedTicket,
  ticketQueryOptions,
} from "@/lib/services/api/tickets/tickets.queries";

/** What every change to a ticket is sent with. */
export type ChangeIds = {
  ticketId: string;
  actionId: string;
  membershipId: string;
};

export type ChangeNotice =
  | { kind: "not-saved" }
  | { kind: "refused"; code: string | null; message: string };

export type TicketChangeState<Change> =
  /** `isLate` when an attempt went through after the page said it had not. */
  | { step: "idle"; saved: Change | null; isLate?: boolean }
  | { step: "saving"; change: Change }
  | { step: "unknown"; change: Change; actionId: string; isChecking: boolean }
  | {
      step: "stopped";
      change: Change;
      actionId: string;
      notice: ChangeNotice;
      /** When the ticket had last changed. Null if it couldn't be loaded. */
      ticketTime: number | null;
    };

type TicketChangeOptions<Change> = {
  ticket: Ticket;
  membershipId: string;
  send: (change: Change & ChangeIds) => Promise<ApiResponse<Ticket>>;
};

function toState<Change>(
  own: TicketChangeState<Change>,
  isInTicket: boolean,
  isOutdated: boolean,
): TicketChangeState<Change> {
  if (isInTicket && "change" in own) {
    return {
      step: "idle",
      saved: own.change,
      isLate: own.step === "stopped",
    };
  }

  return isOutdated ? { step: "idle", saved: null } : own;
}

/**
 * Changes a ticket at most once per request, even when the reply is lost.
 *
 * The ticket itself says whether a change went through, by its action ID. If
 * it isn't there, trying the same change again reuses that ID, because the
 * first request may still arrive. The ID isn't stored: after a reload, the
 * backend refuses a late first request or a second attempt by itself, and the
 * ticket shows which one counted.
 */
export function useTicketChange<Change extends object>({
  ticket,
  membershipId,
  send,
}: TicketChangeOptions<Change>) {
  const { id: ticketId, reference } = ticket;
  const queryClient = useQueryClient();
  /** The ID that each change was last sent with, by the change's content. */
  const actionIds = useRef(new Map<string, string>());

  const [ownState, setState] = useState<TicketChangeState<Change>>({
    step: "idle",
    saved: null,
  });

  // Any load of the ticket can bring the answer, not only the one made to check.
  const isInTicket =
    "actionId" in ownState && hasAction(ticket, ownState.actionId);

  // A refusal no longer applies once the ticket has changed. If the ticket
  // couldn't be loaded, the next load brings the change that caused it.
  const isOutdated =
    ownState.step === "stopped" &&
    ownState.notice.kind === "refused" &&
    ownState.ticketTime !== null &&
    ownState.ticketTime !== lastChangeTime(ticket);

  const state = toState(ownState, isInTicket, isOutdated);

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
    async (change: Change, actionId: string) => {
      setState({ step: "unknown", change, actionId, isChecking: true });

      const latest = await reloadTicket();

      if (!latest) {
        setState({ step: "unknown", change, actionId, isChecking: false });
      } else if (hasAction(latest, actionId)) {
        setState({ step: "idle", saved: change });
      } else {
        setState({
          step: "stopped",
          change,
          actionId,
          notice: { kind: "not-saved" },
          ticketTime: lastChangeTime(latest),
        });
      }
    },
    [reloadTicket],
  );

  const stuck = state.step === "unknown" && !state.isChecking ? state : null;
  const stuckChange = stuck?.change;
  const stuckId = stuck?.actionId;

  const checkAgain = useCallback(() => {
    if (stuckChange && stuckId) {
      void checkOutcome(stuckChange, stuckId);
    }
  }, [stuckChange, stuckId, checkOutcome]);

  useEffect(() => {
    if (!stuckId) {
      return;
    }

    return onlineManager.subscribe((isOnline) => {
      if (isOnline) {
        checkAgain();
      }
    });
  }, [stuckId, checkAgain]);

  async function save(change: Change): Promise<void> {
    const content = JSON.stringify(change);
    const earlierId = actionIds.current.get(content);

    // An ID that already counted can't make the same change a second time.
    const actionId =
      earlierId && !hasAction(ticket, earlierId)
        ? earlierId
        : crypto.randomUUID();

    actionIds.current.set(content, actionId);
    setState({ step: "saving", change });

    try {
      await showChangedTicket(
        queryClient,
        await send({ ...change, ticketId, actionId, membershipId }),
      );

      setState({ step: "idle", saved: change });
    } catch (error) {
      if (isOutcomeUnknown(error)) {
        await checkOutcome(change, actionId);

        return;
      }

      const code = getApiError(error)?.code ?? null;

      // The ticket isn't in the state that the page showed.
      const latest =
        getErrorStatus(error) === 409 && code !== "SESSION_CHANGED"
          ? await reloadTicket()
          : ticket;

      const { message } = toApiError(error, t("The change was not saved"));

      setState({
        step: "stopped",
        change,
        actionId,
        notice: { kind: "refused", code, message },
        ticketTime: latest && lastChangeTime(latest),
      });
    }
  }

  return { state, save, checkAgain };
}
