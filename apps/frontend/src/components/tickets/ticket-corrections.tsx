import { useState } from "react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { useIsOnline } from "@/lib/hooks/use-is-online";
import { useOpenForm } from "@/lib/hooks/use-open-form";
import { useTicketChange } from "@/lib/hooks/use-ticket-change";
import { t } from "@/lib/i18n";
import type {
  CancelTicketVariables,
  RefundMethod,
  Ticket,
} from "@/lib/services/api/tickets/tickets.api";
import {
  useCancelTicket,
  useCorrectTicket,
} from "@/lib/services/api/tickets/tickets.queries";
import { describeMethod } from "@/components/payments/payment-labels";
import { formatRupiah } from "@/lib/utils/pricing";
import { formatShopTime } from "@/lib/utils/shop-time";
import { getBlockedReason } from "./blocked-reason";
import { CancellationForm } from "./cancellation-form";
import { ChangeOutcome } from "./change-outcome";
import { CorrectionForm, type CorrectionValues } from "./correction-form";
import { TicketSection } from "./ticket-section";
import { findOpenTrip } from "./trips";
import { WorkPart } from "./work-card";

export type OrderForm = "correct" | "cancel";

/** With `lines` this corrects the ticket, and without them it is cancelled. */
export type OrderChange = Pick<CancelTicketVariables, "expectedRevision"> &
  (
    | CorrectionValues
    | { reason: string; refundMethod?: RefundMethod; lines?: undefined }
  );

/** Why nobody can correct or cancel this ticket any more, or null. */
function getClosedReason({
  collection,
  cancellation,
  recovery,
  trips,
}: Ticket): string | null {
  if (cancellation) {
    return t("This order is cancelled, so nothing on it can change any more.");
  }

  if (collection) {
    return t(
      "This ticket has been collected, so it can't be corrected or cancelled.",
    );
  }

  if (findOpenTrip({ trips })) {
    return t(
      "This order is on its way. It can be corrected or cancelled once it is back.",
    );
  }

  return recovery
    ? t("Check this order first. It can be corrected or cancelled after that.")
    : null;
}

type OrderWorkOptions = {
  ticket: Ticket;
  membershipId: string;
  /** Whether this is the owner, in a session at the shop. */
  isOwnerAtShop: boolean;
  /** Whether this person takes orders in here. They may cancel one as well. */
  isCounterStaff: boolean;
  /** Whether this shop's corrections go through this app. */
  isWebOnly: boolean;
};

export type OrderWork = ReturnType<typeof useOrderWork>;

/** Kept by the page, because an unknown total also stops the payment. */
export function useOrderWork({
  ticket,
  membershipId,
  isOwnerAtShop,
  isCounterStaff,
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

  // What staff base the change on, even if the ticket changes meanwhile.
  const [openedOn, setOpenedOn] = useState(ticket);

  const closedReason = getClosedReason(ticket);
  const isOpen = isWebOnly && closedReason === null;
  const isOnHold = ticket.holds.some(({ resolution }) => !resolution);
  const canCorrect = isOpen && isOwnerAtShop && !ticket.payment;

  const canCancel = isOpen && (isOwnerAtShop || (isCounterStaff && !isOnHold));

  const chosenForm = forms.openForm as OrderForm | null;

  const openForm =
    (chosenForm === "correct" && canCorrect) ||
    (chosenForm === "cancel" && canCancel)
      ? chosenForm
      : null;

  /** Why someone who could otherwise change the order can't, or null. */
  function getClosedNote(): string | null {
    if (!isOwnerAtShop) {
      return isCounterStaff && isOpen && isOnHold
        ? t("Only the owner can cancel an order that is on hold.")
        : null;
    }

    if (closedReason !== null) {
      return closedReason;
    }

    if (!isWebOnly) {
      return t("Corrections are made on this shop's designated phone.");
    }

    return ticket.payment
      ? t(
          "This ticket has been paid, so it can't be corrected. Cancel it and enter the order again.",
        )
      : null;
  }

  const isOutdated = openForm !== null && openedOn.revision !== ticket.revision;
  const isUncertain = state.step === "saving" || state.step === "unknown";

  return {
    state,
    save,
    checkAgain,
    canCorrect,
    canCancel,
    closedNote: getClosedNote(),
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
        t("You can go on once the last change has been checked."),
      ) ??
      (isOutdated
        ? t(
            "This ticket was corrected after you opened this. Go back, then start again from the new values.",
          )
        : null),
  };
}

/** Tells everyone that nothing is left to do for this order. */
export function CancelledNotice({
  ticket: { cancellation, payment, timeZone },
}: {
  ticket: Ticket;
}) {
  return cancellation ? (
    <Alert variant="destructive" className="rounded-none">
      <AlertTitle>{t("This order was cancelled")}</AlertTitle>
      <AlertDescription>
        <p>
          {t(
            "Don't work on it or take a payment. Laundy no longer tracks this laundry, so give it back to the customer.",
          )}
        </p>
        {payment && cancellation.refundMethod ? (
          <p>
            {t("{amount} was given back{how}.", {
              amount: formatRupiah(payment.amountIdr),
              how: describeMethod(cancellation.refundMethod),
            })}
          </p>
        ) : null}
        <p>{t("Reason: {reason}", { reason: cancellation.reason })}</p>
        <p>
          {cancellation.staffName},{" "}
          {formatShopTime(cancellation.cancelledAt, timeZone)}
        </p>
      </AlertDescription>
    </Alert>
  ) : null;
}

type TicketCorrectionsProps = { ticket: Ticket; work: OrderWork };

/** How an unpaid ticket is put right, or an order is called off. */
export function TicketCorrections({ ticket, work }: TicketCorrectionsProps) {
  const { state, save, openForm, openedOn, blockedReason, isCorrected } = work;

  if (openForm === null && !isCorrected && state.step === "idle") {
    return null;
  }

  const isLost = ticket.holds.some(
    ({ kind, resolution }) => kind === "lost_ticket" && !resolution,
  );

  const isCancelling = "change" in state && state.change.lines === undefined;
  const frame = { blockedReason, onCancel: work.close };

  return (
    <TicketSection title={t("Corrections")} isTitleHidden>
      <ChangeOutcome
        state={state}
        unknown={{
          title: t("Outcome unknown"),
          advice: isCancelling
            ? t(
                "This cancellation may or may not have been saved. Don't work on the laundry or take a payment until this has been checked.",
              )
            : t(
                "This correction may or may not have been saved. Don't take a payment until this has been checked, because the total may have changed.",
              ),
        }}
        onCheckAgain={work.checkAgain}
        canTryAgain={isCancelling ? work.canCancel : work.canCorrect}
      />
      {isCorrected ? (
        <Alert variant="success" role="status" className="rounded-none">
          <AlertTitle>{t("The correction was saved")}</AlertTitle>
          <AlertDescription>
            {t("The total is {total}.", {
              total: formatRupiah(ticket.totalIdr),
            })}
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
            payment={ticket.payment}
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
