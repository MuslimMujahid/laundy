import { useState } from "react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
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
import { getBlockedReason } from "./blocked-reason";
import { CancellationForm } from "./cancellation-form";
import { ChangeOutcome } from "./change-outcome";
import { CorrectionForm, type CorrectionValues } from "./correction-form";
import { TicketSection } from "./ticket-section";
import { WorkPart } from "./work-card";

export type OrderForm = "correct" | "cancel";

/** With `lines` this corrects the ticket, and without them it is cancelled. */
export type OrderChange = Pick<CancelTicketVariables, "expectedRevision"> &
  (CorrectionValues | { reason: string; lines?: undefined });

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

type OrderWorkOptions = {
  ticket: Ticket;
  membershipId: string;
  /** Whether this is the owner, in a session at the shop. */
  isOwnerAtShop: boolean;
  /** Whether this shop's corrections go through this app. */
  isWebOnly: boolean;
};

export type OrderWork = ReturnType<typeof useOrderWork>;

/** Kept by the page, because an unknown total also stops the payment. */
export function useOrderWork({
  ticket,
  membershipId,
  isOwnerAtShop,
  isWebOnly,
}: OrderWorkOptions) {
  const { mutateAsync: correctTicket } = useCorrectTicket();
  const { mutateAsync: cancelTicket } = useCancelTicket();
  const isOnline = useIsOnline();

  const { state, save, checkAgain } = useTicketChange<OrderChange>({
    ticket,
    membershipId,
    send: (change) =>
      change.lines === undefined ? cancelTicket(change) : correctTicket(change),
  });

  const saved = state.step === "idle" ? state.saved : null;

  // What was typed since an attempt that arrived late isn't part of it.
  const isLate = state.step === "idle" && state.isLate;
  const forms = useOpenForm(isLate ? null : saved);

  // What the owner bases the change on, even if the ticket changes meanwhile.
  const [openedOn, setOpenedOn] = useState(ticket);

  const closedReason = getClosedReason(ticket);
  const canChange = isOwnerAtShop && isWebOnly && closedReason === null;
  const openForm = canChange ? (forms.openForm as OrderForm | null) : null;

  const isOutdated = openForm !== null && openedOn.revision !== ticket.revision;
  const isUncertain = state.step === "saving" || state.step === "unknown";

  return {
    state,
    save,
    checkAgain,
    isOwnerAtShop,
    canChange,
    /** Why an owner here can't change the order, or null. */
    closedNote:
      isOwnerAtShop && !canChange
        ? (closedReason ??
          "Corrections are made on this shop's designated phone.")
        : null,
    openForm,
    closedForm: forms.closedForm,
    openedOn,
    open: (form: OrderForm) => {
      setOpenedOn(ticket);
      forms.setOpenForm(form);
    },
    close: () => forms.setOpenForm(null),
    /** Whether a change was sent, but not yet known to be saved or refused. */
    isUncertain,
    isCancelUncertain:
      isUncertain && "change" in state && state.change.lines === undefined,
    /** Whether this page has just corrected the ticket. */
    isCorrected: Boolean(saved?.lines) && openForm === null,
    blockedReason:
      getBlockedReason(
        state.step,
        isOnline,
        "You can go on once the last change has been checked.",
      ) ??
      (isOutdated
        ? "This ticket was corrected after you opened this. Go back, then start again from the new values."
        : null),
  };
}

/** Tells everyone that nothing is left to do for this order. */
export function CancelledNotice({
  ticket: { cancellation, timeZone },
}: {
  ticket: Ticket;
}) {
  return cancellation ? (
    <Alert variant="destructive" className="rounded-none">
      <AlertTitle>This order was cancelled</AlertTitle>
      <AlertDescription>
        <p>
          Don&apos;t work on it or take a payment. Laundy no longer tracks this
          laundry, and the owner gives it back to the customer.
        </p>
        <p>Reason: {cancellation.reason}</p>
        <p>
          {cancellation.staffName},{" "}
          {formatShopTime(cancellation.cancelledAt, timeZone)}
        </p>
      </AlertDescription>
    </Alert>
  ) : null;
}

type TicketCorrectionsProps = { ticket: Ticket; work: OrderWork };

/** How the owner puts an unpaid ticket right, or calls the order off. */
export function TicketCorrections({ ticket, work }: TicketCorrectionsProps) {
  const { state, save, openForm, openedOn, blockedReason, isCorrected } = work;

  if (
    !work.isOwnerAtShop ||
    (openForm === null && !isCorrected && state.step === "idle")
  ) {
    return null;
  }

  const isLost = ticket.holds.some(
    ({ kind, resolution }) => kind === "lost_ticket" && !resolution,
  );

  const frame = { blockedReason, onCancel: work.close };

  return (
    <TicketSection title="Corrections" isTitleHidden>
      <ChangeOutcome
        state={state}
        unknown={{
          title: "Outcome unknown",
          advice:
            state.step === "unknown" && state.change.lines === undefined
              ? "This cancellation may or may not have been saved. Don't work on the laundry or take a payment until this has been checked."
              : "This correction may or may not have been saved. Don't take a payment until this has been checked, because the total may have changed.",
        }}
        onCheckAgain={work.checkAgain}
        canTryAgain={work.canChange}
      />
      {isCorrected ? (
        <Alert variant="success" role="status" className="rounded-none">
          <AlertTitle>The correction was saved</AlertTitle>
          <AlertDescription>
            The total is {formatRupiah(ticket.totalIdr)}.
          </AlertDescription>
        </Alert>
      ) : null}
      {openForm === "correct" ? (
        <WorkPart>
          <CorrectionForm
            ticket={openedOn}
            isCustomerFixed={isLost}
            onSubmit={(values) =>
              save({ ...values, expectedRevision: openedOn.revision })
            }
            {...frame}
          />
        </WorkPart>
      ) : null}
      {openForm === "cancel" ? (
        <WorkPart>
          <CancellationForm
            reference={ticket.reference}
            onSubmit={(values) =>
              save({ ...values, expectedRevision: openedOn.revision })
            }
            {...frame}
          />
        </WorkPart>
      ) : null}
    </TicketSection>
  );
}
