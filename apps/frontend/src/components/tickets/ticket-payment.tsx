import { useState } from "react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { useIsOnline } from "@/lib/hooks/use-is-online";
import {
  useOneTimeAction,
  type OneTimeActionOutcome,
} from "@/lib/hooks/use-one-time-action";
import type { ShopSession } from "@/lib/services/api/shop/shop.api";
import type { Ticket } from "@/lib/services/api/tickets/tickets.api";
import { useRecordPayment } from "@/lib/services/api/tickets/tickets.queries";
import { formatRupiah } from "@/lib/utils/pricing";
import { formatShopTime } from "@/lib/utils/shop-time";
import { OutcomeUnknown } from "@/components/shop/outcome-unknown";
import { singlePress } from "@/components/forms/single-press";
import { TicketSection } from "./ticket-section";

export type CounterWorkProps = {
  ticket: Ticket;
  /** Whether this person works at the counter here. */
  isCounterStaff: boolean;
  shop: Pick<ShopSession["shop"], "id" | "operatingMode">;
  membershipId: string;
};

type TicketPaymentProps = CounterWorkProps & {
  /** Whether this page may have just corrected or cancelled the ticket. */
  isTotalUncertain?: boolean;
};

/** Whether the customer has paid in full, and how staff record it. */
export function TicketPayment({
  ticket,
  isCounterStaff,
  shop,
  membershipId,
  isTotalUncertain = false,
}: TicketPaymentProps) {
  if (ticket.recovery) {
    return (
      <TicketSection title="Payment">
        <PaymentStatus ticket={ticket} isUncertain />
        <p>
          {ticket.payment
            ? "This was paid before the backup."
            : "It was unpaid in the backup. The customer may have paid since, so don't take money before an owner has checked the order."}
        </p>
      </TicketSection>
    );
  }

  if (isCounterStaff && shop.operatingMode === "web") {
    return (
      <PaymentRecorder
        ticket={ticket}
        shopId={shop.id}
        membershipId={membershipId}
        isTotalUncertain={isTotalUncertain}
      />
    );
  }

  return (
    <TicketSection title="Payment">
      <PaymentStatus ticket={ticket} />
      {isCounterStaff && !ticket.payment && !ticket.cancellation ? (
        <p>Payments are recorded on this shop&apos;s designated phone.</p>
      ) : null}
    </TicketSection>
  );
}

type PaymentStatusProps = {
  ticket: Ticket;
  /** Whether a payment may have been recorded that the ticket doesn't show. */
  isUncertain?: boolean;
};

function PaymentStatus({ ticket, isUncertain = false }: PaymentStatusProps) {
  const { payment, totalIdr, timeZone, cancellation } = ticket;

  if (cancellation) {
    return <p>Nothing to pay, because the order was cancelled.</p>;
  }

  const unpaidLabel = isUncertain ? "Not known yet" : "Unpaid";

  return (
    <div>
      <p aria-live="polite">
        <span className="text-muted-foreground">Status: </span>
        <span className="font-medium">{payment ? "Paid" : unpaidLabel}</span>
        <span>, {formatRupiah(payment?.amountIdr ?? totalIdr)}</span>
      </p>
      {payment ? (
        <p className="text-sm text-muted-foreground">
          Recorded by {payment.staffName},{" "}
          {formatShopTime(payment.recordedAt, timeZone)}
        </p>
      ) : null}
    </div>
  );
}

type PaymentRecorderProps = Pick<
  TicketPaymentProps,
  "ticket" | "membershipId" | "isTotalUncertain"
> & {
  shopId: string;
};

function PaymentRecorder({
  ticket,
  shopId,
  membershipId,
  isTotalUncertain,
}: PaymentRecorderProps) {
  const { id: ticketId, totalIdr: amountIdr, payment } = ticket;
  const { mutateAsync: recordPayment } = useRecordPayment();
  const isOnline = useIsOnline();

  // Staff confirm one amount. If the total is corrected meanwhile, they have to
  // look at the new one before they are asked again.
  const [askingFor, setAskingFor] = useState<number | null>(null);
  const isAsking = askingFor !== null;

  if (isAsking && askingFor !== amountIdr) {
    setAskingFor(null);
  }

  const { state, run, checkAgain } = useOneTimeAction({
    action: "payment",
    shopId,
    ticket,
    recordedId: payment?.actionId ?? null,
    send: (actionId) =>
      recordPayment({ ticketId, actionId, membershipId, amountIdr }),
  });

  const outcome = state.step === "ready" ? state.outcome : null;

  // Also true if the ticket couldn't be loaded again to show the payment.
  const wasAlreadyPaid = outcome?.kind === "someone-else";

  if (ticket.cancellation) {
    return (
      <TicketSection title="Payment">
        <PaymentStatus ticket={ticket} />
        {outcome || state.step === "unknown" ? (
          <Alert variant="destructive">
            <AlertTitle>Your payment was not recorded</AlertTitle>
            <AlertDescription>
              The order was cancelled first. If you took the customer&apos;s
              money, give it back.
            </AlertDescription>
          </Alert>
        ) : null}
      </TicketSection>
    );
  }

  if (payment || wasAlreadyPaid) {
    return (
      <TicketSection title="Payment">
        <PaymentStatus ticket={ticket} isUncertain />
        {wasAlreadyPaid ? (
          <Alert>
            <AlertTitle>This ticket had already been paid</AlertTitle>
            <AlertDescription>
              Nothing was recorded a second time. Don&apos;t take the money
              again.
            </AlertDescription>
          </Alert>
        ) : null}
      </TicketSection>
    );
  }

  if (state.step === "unknown") {
    return (
      <TicketSection title="Payment">
        <PaymentStatus ticket={ticket} isUncertain />
        <OutcomeUnknown
          title="Outcome unknown"
          isChecking={state.isChecking}
          onCheckAgain={checkAgain}
        >
          This payment may or may not have been recorded. Don&apos;t ask for the
          money again until this has been checked.
        </OutcomeUnknown>
      </TicketSection>
    );
  }

  const isSending = state.step === "sending";

  const uncertainReason = isTotalUncertain
    ? "This ticket may have just been corrected or cancelled. No payment can be recorded until that has been checked."
    : null;

  const blockedReason = isOnline
    ? uncertainReason
    : "Disconnected. No payment can be recorded until the connection is back.";

  return (
    <TicketSection title="Payment">
      <PaymentStatus ticket={ticket} />
      {outcome && !isAsking ? <PaymentNotice outcome={outcome} /> : null}
      {isAsking ? (
        <div
          role="group"
          aria-labelledby="payment-question"
          aria-describedby="payment-warning"
          className="flex flex-col items-start gap-3"
        >
          <p id="payment-question" className="font-medium">
            Have you received {formatRupiah(amountIdr)} in full?
          </p>
          <p id="payment-warning" className="text-sm text-muted-foreground">
            A recorded payment can&apos;t be undone.
          </p>
          <div className="flex gap-2">
            <Button
              variant="outline"
              autoFocus
              focusableWhenDisabled
              disabled={isSending}
              {...singlePress(() => setAskingFor(null))}
            >
              Cancel
            </Button>
            <Button
              focusableWhenDisabled
              disabled={isSending || blockedReason !== null}
              aria-describedby="payment-blocked-reason"
              {...singlePress(() => void run().then(() => setAskingFor(null)))}
            >
              Yes, record payment
            </Button>
          </div>
        </div>
      ) : (
        <Button
          className="self-start"
          focusableWhenDisabled
          disabled={blockedReason !== null}
          aria-describedby="payment-blocked-reason"
          {...singlePress(() => setAskingFor(amountIdr))}
        >
          Record payment
        </Button>
      )}
      <p
        id="payment-blocked-reason"
        role="status"
        className="text-sm text-muted-foreground"
      >
        {isSending ? "Saving…" : blockedReason}
      </p>
    </TicketSection>
  );
}

function PaymentNotice({ outcome }: { outcome: OneTimeActionOutcome }) {
  return outcome.kind === "refused" ? (
    <Alert variant="destructive">
      <AlertTitle>The payment was not recorded</AlertTitle>
      <AlertDescription>{outcome.message}</AlertDescription>
    </Alert>
  ) : (
    <Alert>
      <AlertTitle>The payment was not recorded</AlertTitle>
      <AlertDescription>
        Record it again. If the first attempt still arrives, it won&apos;t count
        twice.
      </AlertDescription>
    </Alert>
  );
}
