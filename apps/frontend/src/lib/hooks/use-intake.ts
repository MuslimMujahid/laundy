import { onlineManager, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";
import { t } from "@/lib/i18n";
import {
  getApiError,
  isOutcomeUnknown,
  toApiError,
} from "@/lib/services/api/api";
import type {
  CreateTicketVariables,
  Ticket,
} from "@/lib/services/api/tickets/tickets.api";
import {
  actionQueryOptions,
  useCreateTicket,
} from "@/lib/services/api/tickets/tickets.queries";
import {
  clearPendingIntake,
  readPendingIntake,
  writePendingIntake,
} from "@/lib/services/pending-intake";

export type IntakeNotice =
  | { kind: "not-found" }
  | { kind: "rates-changed" }
  | { kind: "promo-over" }
  | { kind: "delivery-changed" }
  /** The request became another order, or was cancelled. */
  | { kind: "pickup-over" }
  | { kind: "different-ticket"; reference: string }
  | { kind: "refused"; message: string };

export type IntakeState =
  | { step: "editing"; notice: IntakeNotice | null }
  | { step: "saving" }
  | { step: "unknown"; isChecking: boolean }
  | { step: "saved"; ticket: Ticket; confirmedAt: number };

type SaveVariables = Omit<CreateTicketVariables, "actionId" | "membershipId">;

/** Whether staff quoted a total that no longer counts. */
export const changesTotal = (notice: IntakeNotice | null): boolean =>
  notice?.kind === "rates-changed" ||
  notice?.kind === "promo-over" ||
  notice?.kind === "delivery-changed";

function toNotice(error: unknown): IntakeNotice {
  const apiError = getApiError(error);
  const reference = apiError?.details.reference;

  if (apiError?.code === "RATES_CHANGED") {
    return { kind: "rates-changed" };
  }

  if (apiError?.code === "PROMO_NOT_VALID") {
    return { kind: "promo-over" };
  }

  if (apiError?.code === "DELIVERY_CHANGED") {
    return { kind: "delivery-changed" };
  }

  if (apiError?.code === "PICKUP_CHANGED") {
    return { kind: "pickup-over" };
  }

  if (
    apiError?.code === "ACTION_CONTENT_MISMATCH" &&
    typeof reference === "string"
  ) {
    return { kind: "different-ticket", reference };
  }

  const { message } = toApiError(error, t("The ticket was not saved"));

  return { kind: "refused", message };
}

/**
 * Saves a ticket at most once, even when the reply is lost.
 *
 * One action ID covers every attempt at a ticket until a save is confirmed. A
 * lookup that finds nothing keeps it too: the first request may still be on its
 * way, and a new ID could then save the ticket twice.
 *
 * Session storage is the only place that ID is kept. It is removed once staff
 * have seen the saved ticket, not when the reply arrives: someone who left the
 * page must find the ticket on return, not an empty form.
 */
export function useIntake(shopId: string, membershipId: string) {
  const queryClient = useQueryClient();
  const { mutateAsync: createTicket } = useCreateTicket();
  const isOnPage = useRef(true);

  const [state, setState] = useState<IntakeState>(() =>
    readPendingIntake(shopId)
      ? { step: "unknown", isChecking: true }
      : { step: "editing", notice: null },
  );

  useEffect(() => {
    isOnPage.current = true;

    return () => {
      isOnPage.current = false;
    };
  }, []);

  const confirmSaved = useCallback(
    (ticket: Ticket) => {
      if (isOnPage.current) {
        clearPendingIntake(shopId);
        setState({ step: "saved", ticket, confirmedAt: Date.now() });
      }
    },
    [shopId],
  );

  const lookUp = useCallback(
    (id: string): Promise<void> =>
      queryClient.fetchQuery(actionQueryOptions(id)).then(
        ({ data }) => confirmSaved(data.ticket),
        (error: unknown) =>
          setState(
            getApiError(error)?.code === "NOT_FOUND"
              ? { step: "editing", notice: { kind: "not-found" } }
              : { step: "unknown", isChecking: false },
          ),
      ),
    [queryClient, confirmSaved],
  );

  const checkAgain = useCallback(() => {
    const pendingId = readPendingIntake(shopId);

    if (pendingId) {
      setState({ step: "unknown", isChecking: true });
      void lookUp(pendingId);
    }
  }, [shopId, lookUp]);

  // A pending ID at the start means the page was reloaded during a save.
  useEffect(() => {
    const pendingId = readPendingIntake(shopId);

    if (pendingId) {
      void lookUp(pendingId);
    }
  }, [shopId, lookUp]);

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

  async function save(
    variables: SaveVariables,
    refreshRates: () => Promise<unknown>,
  ): Promise<void> {
    const id = readPendingIntake(shopId) ?? crypto.randomUUID();

    // Stored first: without it, a reload during the save would lose the ID.
    writePendingIntake(shopId, id);
    setState({ step: "saving" });

    try {
      const { data } = await createTicket({
        ...variables,
        actionId: id,
        membershipId,
      });

      confirmSaved(data);
    } catch (error) {
      if (isOutcomeUnknown(error)) {
        setState({ step: "unknown", isChecking: true });
        await lookUp(id);
      } else {
        const notice = toNotice(error);

        // The request can never become an order of this page any more, so an
        // order that staff take in next must not look for this one.
        if (notice.kind === "pickup-over") {
          clearPendingIntake(shopId);
        }

        // Load what counts now before asking staff to confirm the new total.
        if (changesTotal(notice)) {
          await refreshRates();
        }

        setState({ step: "editing", notice });
      }
    }
  }

  /** Starts over with a new action ID. */
  function startNewTicket(): void {
    clearPendingIntake(shopId);
    setState({ step: "editing", notice: null });
  }

  return { state, save, checkAgain, startNewTicket };
}
