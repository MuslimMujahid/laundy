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
import { OutcomeUnknown } from "./outcome-unknown";
import { singlePress } from "./single-press";
import { TicketSection } from "./ticket-section";

export type CounterWorkProps = {
  ticket: Ticket;
  /** Whether this person works at the counter here. */
  isCounterStaff: boolean;
  shop: Pick<ShopSession["shop"], "id" | "operatingMode">;
  membershipId: string;
};

/** Whether the customer has paid in full, and how staff record it. */
export function TicketPayment({
  ticket,
  isCounterStaff,
  shop,
  membershipId,
}: CounterWorkProps) {
  if (isCounterStaff && shop.operatingMode === "web") {
    return (
      <PaymentRecorder
        ticket={ticket}
        shopId={shop.id}
        membershipId={membershipId}
      />
    );
  }

  return (
    <TicketSection title="Payment">
      <PaymentStatus ticket={ticket} />
      {isCounterStaff && !ticket.payment ? (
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
  const { payment, totalIdr, timeZone } = ticket;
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
  CounterWorkProps,
  "ticket" | "membershipId"
> & {
  shopId: string;
};

function PaymentRecorder({
  ticket,
  shopId,
  membershipId,
}: PaymentRecorderProps) {
  const { id: ticketId, totalIdr: amountIdr, payment } = ticket;
  const { mutateAsync: recordPayment } = useRecordPayment();
  const isOnline = useIsOnline();
  const [isAsking, setIsAsking] = useState(false);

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

  const blockedReason = isOnline
    ? null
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
              {...singlePress(() => setIsAsking(false))}
            >
              Cancel
            </Button>
            <Button
              focusableWhenDisabled
              disabled={isSending || blockedReason !== null}
              aria-describedby="payment-blocked-reason"
              {...singlePress(() => void run().then(() => setIsAsking(false)))}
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
          {...singlePress(() => setIsAsking(true))}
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
