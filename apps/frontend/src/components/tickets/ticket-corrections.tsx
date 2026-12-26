import { useState, type Ref } from "react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { useIsOnline } from "@/lib/hooks/use-is-online";
import { useOpenForm } from "@/lib/hooks/use-open-form";
import { useTicketChange } from "@/lib/hooks/use-ticket-change";
import type {
  CancelTicketVariables,
  Ticket,
} from "@/lib/services/api/tickets/tickets.api";
import {
  useCancelTicket,
  useCorrectTicket,
} from "@/lib/services/api/tickets/tickets.queries";
import { formatRupiah } from "@/lib/utils/pricing";
import { formatShopTime } from "@/lib/utils/shop-time";
import { CancellationForm } from "./cancellation-form";
import { ChangeOutcome } from "./change-outcome";
import { CorrectionForm, type CorrectionValues } from "./correction-form";
import { singlePress } from "@/components/forms/single-press";
import { TicketSection } from "./ticket-section";

const BLOCKED_REASON_ID = "correction-blocked-reason";

type OrderForm = "correct" | "cancel";

/** With `lines` this corrects the ticket, and without them it is cancelled. */
export type OrderChange = Pick<CancelTicketVariables, "expectedRevision"> &
  (CorrectionValues | { reason: string; lines?: undefined });

type OrderChanger = ReturnType<typeof useOrderChange>;

/** Kept by the page, because an unknown total also stops the payment. */
export function useOrderChange(ticket: Ticket, membershipId: string) {
  const { mutateAsync: correctTicket } = useCorrectTicket();
  const { mutateAsync: cancelTicket } = useCancelTicket();

  return useTicketChange<OrderChange>({
    ticket,
    membershipId,
    send: (change) =>
      change.lines === undefined ? cancelTicket(change) : correctTicket(change),
  });
}

/** Tells everyone that nothing is left to do for this order. */
export function CancelledNotice({
  ticket: { cancellation, timeZone },
  ref,
}: {
  ticket: Ticket;
  ref: Ref<HTMLDivElement>;
}) {
  return cancellation ? (
    <Alert
      ref={ref}
      tabIndex={-1}
      variant="destructive"
      className="outline-none focus-visible:ring-3 focus-visible:ring-ring/30"
    >
      <AlertTitle>This order was cancelled</AlertTitle>
      <AlertDescription>
        <p>
          Don&apos;t work on it or take a payment. Laundy no longer tracks this
          laundry, and the owner gives it back to the customer.
        </p>
        <p className="break-words">Reason: {cancellation.reason}</p>
        <p>
          {cancellation.staffName},{" "}
          {formatShopTime(cancellation.cancelledAt, timeZone)}
        </p>
      </AlertDescription>
    </Alert>
  ) : null;
}

/** Why the owner can't correct or cancel this ticket any more, or null. */
function getClosedReason({
  payment,
  collection,
  cancellation,
  recovery,
}: Ticket): string | null {
  if (cancellation) {
    return "This order is cancelled, so nothing on it can change any more.";
  }

  if (collection) {
    return "This ticket has been collected, so it can't be corrected or cancelled.";
  }

  if (payment) {
    return "This ticket has been paid, so it can't be corrected or cancelled. Settle a refund with the customer outside Laundy.";
  }

  return recovery
    ? "Check this order first. If it hasn't been paid, it can be corrected or cancelled after that."
    : null;
}

type TicketCorrectionsProps = {
  ticket: Ticket;
  change: OrderChanger;
  /** Whether this shop's corrections go through this app. */
  isWebOnly: boolean;
};

/** How the owner puts an unpaid ticket right, or calls the order off. */
export function TicketCorrections({
  ticket,
  change: { state, save, checkAgain },
  isWebOnly,
}: TicketCorrectionsProps) {
  const isOnline = useIsOnline();
  const saved = state.step === "idle" ? state.saved : null;

  // What was typed since an attempt that arrived late isn't part of it.
  const isLate = state.step === "idle" && state.isLate;
  const { openForm, setOpenForm } = useOpenForm(isLate ? null : saved);

  // What the owner bases the change on, even if the ticket changes meanwhile.
  const [openedOn, setOpenedOn] = useState(ticket);

  const closedReason = getClosedReason(ticket);

  const outcome = (
    <ChangeOutcome
      state={state}
      unknown={{
        title: "Outcome unknown",
        advice:
          state.step === "unknown" && state.change.lines === undefined
            ? "This cancellation may or may not have been saved. Don't work on the laundry or take a payment until this has been checked."
            : "This correction may or may not have been saved. Don't take a payment until this has been checked, because the total may have changed.",
      }}
      onCheckAgain={checkAgain}
      canTryAgain={closedReason === null}
    />
  );

  if (!isWebOnly || closedReason) {
    return (
      <TicketSection title="Corrections">
        {outcome}
        <p>
          {closedReason ??
            "Corrections are made on this shop's designated phone."}
        </p>
      </TicketSection>
    );
  }

  const open = (form: OrderForm) => {
    setOpenedOn(ticket);
    setOpenForm(form);
  };

  const isOutdated = openForm !== null && openedOn.revision !== ticket.revision;

  const blockedReason =
    getBlockedReason(state.step, isOnline) ??
    (isOutdated
      ? "This ticket was corrected after you opened this. Go back, then start again from the new values."
      : null);

  const frame = {
    blockedReason,
    blockedReasonId: BLOCKED_REASON_ID,
    onCancel: () => setOpenForm(null),
  };

  const isLost = ticket.holds.some(
    ({ kind, resolution }) => kind === "lost_ticket" && !resolution,
  );

  const savedMessage =
    saved?.lines && openForm === null
      ? `The correction was saved. The total is ${formatRupiah(ticket.totalIdr)}.`
      : null;

  return (
    <TicketSection title="Corrections">
      {outcome}
      {openForm === "correct" ? (
        <CorrectionForm
          ticket={openedOn}
          isCustomerFixed={isLost}
          onSubmit={(values) =>
            save({ ...values, expectedRevision: openedOn.revision })
          }
          {...frame}
        />
      ) : null}
      {openForm === "cancel" ? (
        <CancellationForm
          reference={ticket.reference}
          onSubmit={(values) =>
            save({ ...values, expectedRevision: openedOn.revision })
          }
          {...frame}
        />
      ) : null}
      {openForm === null ? (
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            focusableWhenDisabled
            disabled={blockedReason !== null}
            aria-describedby={BLOCKED_REASON_ID}
            {...singlePress(() => open("correct"))}
          >
            Correct this ticket
          </Button>
          <Button
            variant="outline"
            focusableWhenDisabled
            disabled={blockedReason !== null}
            aria-describedby={BLOCKED_REASON_ID}
            {...singlePress(() => open("cancel"))}
          >
            Cancel this order
          </Button>
        </div>
      ) : null}
      <p
        id={BLOCKED_REASON_ID}
        role="status"
        className="text-sm text-muted-foreground"
      >
        {blockedReason ?? savedMessage}
      </p>
    </TicketSection>
  );
}

function getBlockedReason(step: string, isOnline: boolean): string | null {
  if (step === "saving") {
    return "Saving…";
  }

  if (step === "unknown") {
    return "You can go on once the last change has been checked.";
  }

  return isOnline
    ? null
    : "Disconnected. Nothing can be changed until the connection is back.";
}
