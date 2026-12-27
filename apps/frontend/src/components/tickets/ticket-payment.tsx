import { useState } from "react";
import { singlePress } from "@/components/forms/single-press";
import {
  NO_EVIDENCE,
  PaymentEvidenceFields,
  readEvidence,
  type EvidenceDraft,
} from "@/components/payments/payment-evidence";
import { OutcomeUnknown } from "@/components/shop/outcome-unknown";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { useIsOnline } from "@/lib/hooks/use-is-online";
import {
  useOneTimeAction,
  type OneTimeActionOutcome,
} from "@/lib/hooks/use-one-time-action";
import { t, translateMessage } from "@/lib/i18n";
import type { Ticket } from "@/lib/services/api/tickets/tickets.api";
import { useRecordPayment } from "@/lib/services/api/tickets/tickets.queries";
import { formatRupiah } from "@/lib/utils/pricing";
import { TicketSection } from "./ticket-section";
import { BandButtons, WorkPart } from "./work-card";

const BLOCKED_REASON_ID = "payment-blocked-reason";

export type CounterWork = {
  ticket: Ticket;
  shopId: string;
  membershipId: string;
  /** Whether this person takes payments and hands over laundry here. */
  isActive: boolean;
};

export type PaymentWork = ReturnType<typeof usePayment>;

/** Kept by the page, because a payment also decides what comes next. */
export function usePayment({
  ticket,
  shopId,
  membershipId,
  isActive,
}: CounterWork) {
  const { id: ticketId, totalIdr: amountIdr, payment } = ticket;
  const { mutateAsync: recordPayment } = useRecordPayment();

  // Staff confirm one amount. If the total is corrected meanwhile, they have to
  // look at the new one before they are asked again.
  const [askingFor, setAskingFor] = useState<number | null>(null);

  const [wasCancelled, setWasCancelled] = useState(false);

  // Stays after an attempt that wasn't recorded, so staff don't have to ask the
  // customer for their screen again.
  const [draft, setDraft] = useState(NO_EVIDENCE);

  if (askingFor !== null && askingFor !== amountIdr) {
    setAskingFor(null);
  }

  // What is filled in belongs to one payment of one amount.
  const [draftFor, setDraftFor] = useState(amountIdr);

  if (draft !== NO_EVIDENCE && (payment || draftFor !== amountIdr)) {
    setDraft(NO_EVIDENCE);
  }

  const { evidence, missing } = readEvidence(draft);

  const { state, run, checkAgain } = useOneTimeAction({
    action: "payment",
    shopId,
    ticket,
    isActive,
    recordedId: payment?.actionId ?? null,
    send: (actionId) => {
      if (!evidence) {
        throw new Error(t("A payment can't be sent without its method"));
      }

      return recordPayment({
        ticketId,
        actionId,
        membershipId,
        amountIdr,
        evidence,
      });
    },
  });

  const outcome = state.step === "ready" ? state.outcome : null;

  // Also true if the ticket couldn't be loaded again to show the payment.
  const wasAlreadyPaid = outcome?.kind === "someone-else";

  const isOpen =
    isActive &&
    !payment &&
    !wasAlreadyPaid &&
    !ticket.cancellation &&
    !ticket.recovery;

  function stopAsking() {
    setAskingFor(null);
    setDraft(NO_EVIDENCE);
  }

  return {
    outcome,
    state,
    checkAgain,
    wasAlreadyPaid,
    draft,
    changeDraft: (change: Partial<EvidenceDraft>) => {
      setDraftFor(amountIdr);
      setDraft((current) => ({ ...current, ...change }));
    },
    /** What staff still have to fill in, or null. */
    missing,
    /** Whether staff can still be asked for a payment. */
    isOpen,
    isAsking: isOpen && askingFor !== null && state.step !== "unknown",
    /** Whether a payment may have been recorded that the ticket doesn't show. */
    isUncertain: !payment && (state.step === "unknown" || wasAlreadyPaid),
    /** Whether staff left the question. Its button gets the focus back. */
    wasCancelled,
    ask: () => {
      setWasCancelled(false);
      setAskingFor(amountIdr);
    },
    cancel: () => {
      setWasCancelled(true);
      stopAsking();
    },
    /** Closes the question for something else, unless it was just answered. */
    close: () => {
      if (state.step !== "sending") {
        setWasCancelled(false);
        stopAsking();
      }
    },
    confirm: () => {
      if (evidence) {
        void run().then(() => setAskingFor(null));
      }
    },
  };
}

type TicketPaymentProps = {
  ticket: Ticket;
  payment: PaymentWork;
  /** Whether this page may have just corrected or cancelled the ticket. */
  isTotalUncertain?: boolean;
};

/** The question before a payment, and what became of it. */
export function TicketPayment({
  ticket,
  payment,
  isTotalUncertain = false,
}: TicketPaymentProps) {
  const { outcome, state, wasAlreadyPaid, isOpen, isAsking } = payment;

  const content = () => {
    if (ticket.cancellation) {
      return outcome || state.step === "unknown" ? (
        <Alert variant="destructive" className="rounded-none">
          <AlertTitle>{t("Your payment was not recorded")}</AlertTitle>
          <AlertDescription>
            {t(
              "The order was cancelled first. If you took the customer's money, give it back.",
            )}
          </AlertDescription>
        </Alert>
      ) : null;
    }

    if (wasAlreadyPaid) {
      return (
        <Alert className="rounded-none border-t">
          <AlertTitle>{t("This ticket had already been paid")}</AlertTitle>
          <AlertDescription>
            {t(
              "Nothing was recorded a second time. Don't take the money again.",
            )}
          </AlertDescription>
        </Alert>
      );
    }

    if (!isOpen) {
      return null;
    }

    if (state.step === "unknown") {
      return (
        <OutcomeUnknown
          title={t("Outcome unknown")}
          isChecking={state.isChecking}
          onCheckAgain={payment.checkAgain}
        >
          {t(
            "This payment may or may not have been recorded. Don't ask for the money again until this has been checked.",
          )}
        </OutcomeUnknown>
      );
    }

    if (isAsking) {
      return (
        <PaymentQuestion
          amountIdr={ticket.totalIdr}
          payment={payment}
          isTotalUncertain={isTotalUncertain}
        />
      );
    }

    return outcome ? <PaymentNotice outcome={outcome} /> : null;
  };

  const shown = content();

  return shown ? (
    <TicketSection title={t("Payment")} isTitleHidden>
      {shown}
    </TicketSection>
  ) : null;
}

type PaymentQuestionProps = {
  amountIdr: number;
  payment: PaymentWork;
  isTotalUncertain: boolean;
};

function PaymentQuestion({
  amountIdr,
  payment: { state, draft, missing, changeDraft, cancel, confirm },
  isTotalUncertain,
}: PaymentQuestionProps) {
  const isOnline = useIsOnline();
  const isSending = state.step === "sending";

  const uncertainReason = isTotalUncertain
    ? t(
        "This ticket may have just been corrected or cancelled. No payment can be recorded until that has been checked.",
      )
    : null;

  const blockedReason = isOnline
    ? (uncertainReason ?? (missing && translateMessage(missing)))
    : t(
        "Disconnected. No payment can be recorded until the connection is back.",
      );

  return (
    <div
      role="group"
      aria-labelledby="payment-question"
      aria-describedby="payment-warning"
    >
      <WorkPart>
        <PaymentEvidenceFields
          draft={draft}
          isLocked={isSending}
          startsFocused
          onChange={changeDraft}
        />
      </WorkPart>
      <div className="surface-primary flex flex-col gap-5 px-4 py-5 @2xl:px-6 @2xl:py-6">
        <div>
          <p id="payment-question" className="text-xl font-bold @2xl:text-2xl">
            {t("Have you received {amount} in full?", {
              amount: formatRupiah(amountIdr),
            })}
          </p>
          <p id="payment-warning" className="mt-2 text-on-primary-soft">
            {t(
              "A recorded payment can't be changed. It only goes back if the whole order is cancelled.",
            )}
          </p>
        </div>
        <BandButtons>
          <Button
            variant="on-primary"
            focusableWhenDisabled
            disabled={isSending}
            {...singlePress(cancel)}
          >
            {t("Cancel")}
          </Button>
          <Button
            variant="tag"
            focusableWhenDisabled
            disabled={isSending || blockedReason !== null}
            aria-describedby={BLOCKED_REASON_ID}
            {...singlePress(confirm)}
          >
            {t("Yes, record payment")}
          </Button>
        </BandButtons>
        <p
          id={BLOCKED_REASON_ID}
          role="status"
          className="text-on-primary-soft empty:absolute"
        >
          {isSending ? t("Saving…") : blockedReason}
        </p>
      </div>
    </div>
  );
}

function PaymentNotice({ outcome }: { outcome: OneTimeActionOutcome }) {
  return (
    <Alert variant="destructive" className="rounded-none">
      <AlertTitle>{t("The payment was not recorded")}</AlertTitle>
      <AlertDescription>
        {outcome.kind === "refused"
          ? outcome.message
          : t(
              "Record it again. If the first attempt still arrives, it won't count twice.",
            )}
      </AlertDescription>
    </Alert>
  );
}
