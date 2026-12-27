import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { CheckIcon } from "lucide-react";
import { useLayoutEffect, useRef } from "react";
import { TagHole } from "@/components/brand/tag-hole";
import { singlePress } from "@/components/forms/single-press";
import { describeMethod } from "@/components/payments/payment-labels";
import { NotaButton, useNotaPrint } from "@/components/nota/print-nota";
import { StaleNotice } from "@/components/shop/stale-notice";
import { Button, buttonVariants } from "@/components/ui/button";
import { useFocusRecovery } from "@/lib/hooks/use-focus-recovery";
import { useIsOnline } from "@/lib/hooks/use-is-online";
import { useNow } from "@/lib/hooks/use-now";
import type { ShopSession } from "@/lib/services/api/shop/shop.api";
import type { Ticket } from "@/lib/services/api/tickets/tickets.api";
import { ticketQueryOptions } from "@/lib/services/api/tickets/tickets.queries";
import { formatRupiah } from "@/lib/utils/pricing";
import {
  describePast,
  describeDayAndTime,
  describeShopDay,
  formatShopClock,
  formatShopDate,
} from "@/lib/utils/shop-time";
import { cn } from "@/lib/utils/cn";
import { hasLongNumber } from "./long-number";
import { SummaryLines } from "./order-summary";
import { TicketMessages } from "./ticket-messages";
import { TicketPayment, usePayment } from "./ticket-payment";

const BLOCKED_REASON_ID = "saved-ticket-blocked-reason";

type SavedTicketProps = Pick<ShopSession, "shop" | "membershipId"> & {
  /** The ticket as it was when the save was confirmed. */
  savedTicket: Ticket;
  /** When that was, in milliseconds. */
  confirmedAt: number;
  onNewTicket: () => void;
};

/** What staff see right after a ticket is saved. */
export function SavedTicket({
  savedTicket,
  confirmedAt,
  shop,
  membershipId,
  onNewTicket,
}: SavedTicketProps) {
  // Stays up to date, so staff never ask for money that a colleague took.
  const { data, dataUpdatedAt, isError } = useQuery({
    ...ticketQueryOptions(savedTicket.reference),
    initialData: { data: savedTicket },
    initialDataUpdatedAt: confirmedAt,
  });

  const isOnline = useIsOnline();
  const now = useNow().wall;
  const ticket = data.data;
  const { reference } = ticket;
  const isWebOnly = shop.operatingMode === "web";

  const payment = usePayment({
    ticket,
    shopId: shop.id,
    membershipId,
    isActive: isWebOnly,
  });

  const nota = useNotaPrint({ ticket, shopName: shop.name });

  const headingRef = useRef<HTMLHeadingElement>(null);
  const focusHandlers = useFocusRecovery(headingRef);

  // The form that had the focus is gone. No button gets it instead, so that a
  // second press of Enter does nothing.
  useLayoutEffect(() => headingRef.current?.focus(), []);

  const canAsk = payment.isOpen && !payment.isAsking && !payment.isUncertain;

  const disconnectedReason = canAsk
    ? "Disconnected. No payment can be recorded and no nota printed until the connection is back."
    : "Disconnected. No nota can be printed until the connection is back.";

  return (
    <div
      className="mx-auto grid w-full max-w-360 items-start gap-5 px-4 py-6 lg:grid-cols-[minmax(0,1fr)_minmax(20rem,27rem)] lg:gap-x-10 lg:px-12 lg:py-20"
      {...focusHandlers}
    >
      {isOnline && !isError ? null : (
        <div className="lg:col-span-2">
          <StaleNotice confirmedAt={dataUpdatedAt} timeZone={ticket.timeZone} />
        </div>
      )}

      {/* On a phone this comes first. Elsewhere it shows above the lines, but
          this one stays, because it gets the keyboard focus. */}
      <h1
        ref={headingRef}
        tabIndex={-1}
        className="flex items-center gap-3 text-2xl font-bold outline-none lg:sr-only"
      >
        <CheckIcon
          aria-hidden="true"
          className="size-7 stroke-3 text-success"
        />
        <span role="status">Ticket saved</span>
      </h1>

      <SavedTag ticket={ticket} now={now} />

      <div className="flex flex-col gap-5">
        <div className="overflow-hidden rounded-lg bg-card">
          <div className="flex flex-col gap-4 p-4 lg:p-8 lg:pb-6">
            <p
              aria-hidden="true"
              className="hidden items-center gap-3 text-2xl font-bold lg:flex"
            >
              <CheckIcon className="size-7 stroke-3 text-success" />
              Ticket saved
            </p>
            <SummaryLines lines={ticket.lines} />
            <p className="flex items-center justify-between gap-4 border-t pt-4">
              <span className="text-lg font-semibold">Total</span>
              <span className="text-2xl font-bold tabular-nums">
                {formatRupiah(ticket.totalIdr)}
              </span>
            </p>
            <PaymentStatus
              ticket={ticket}
              isUncertain={payment.isUncertain}
              now={now}
            />
            <TicketMessages ticket={ticket} now={now} />
            {ticket.payment || isWebOnly ? null : (
              <p>Payments are recorded on this shop&apos;s designated phone.</p>
            )}
          </div>
          <TicketPayment ticket={ticket} payment={payment} />
        </div>

        <div className="flex flex-col gap-3">
          {canAsk ? (
            <Button
              size="lg"
              autoFocus={payment.wasCancelled}
              focusableWhenDisabled
              disabled={!isOnline}
              aria-describedby={BLOCKED_REASON_ID}
              {...singlePress(payment.ask)}
            >
              Record payment
            </Button>
          ) : null}
          <Button
            size="lg"
            variant={ticket.payment ? "default" : "outline"}
            {...singlePress(onNewTicket)}
          >
            New ticket
          </Button>
          <div className="flex flex-wrap gap-3">
            <NotaButton
              nota={nota}
              size="lg"
              className="flex-1"
              aria-describedby={BLOCKED_REASON_ID}
            />
            <Link
              to="/tickets/$reference"
              params={{ reference }}
              className={cn(
                buttonVariants({ variant: "outline", size: "lg" }),
                "flex-1",
              )}
            >
              Open {reference}
            </Link>
          </div>
          <p
            id={BLOCKED_REASON_ID}
            role="status"
            className="text-muted-foreground empty:absolute"
          >
            {isOnline ? null : disconnectedReason}
          </p>
          <p role="status" className="empty:absolute">
            {nota.failure}
          </p>
        </div>
      </div>
    </div>
  );
}

type TicketNow = { ticket: Ticket; now: number };

/** As large as it can be, because staff copy it from here to the bag. */
function SavedTag({
  ticket: { reference, customerName, customerPhone, promisedAt, timeZone },
  now,
}: TicketNow) {
  return (
    <div className="@container">
      <div className="tag-shape-top relative px-5 pt-15 pb-3 @2xl:tag-shape @2xl:py-12 @2xl:pr-13 @2xl:pl-23 @2xl:[--tag-cut:2.25rem]">
        <TagHole className="top-6 left-1/2 -translate-x-1/2 @2xl:top-1/2 @2xl:left-6.5 @2xl:translate-x-0 @2xl:-translate-y-1/2" />
        <p className="text-lg font-semibold @2xl:text-xl">
          Write this on the bag
        </p>
        <p
          className={cn(
            "leading-none font-bold tracking-tighter whitespace-nowrap @2xl:my-10",
            hasLongNumber(reference)
              ? "text-[length:min(19cqw,4.75rem)] @2xl:text-[length:min(17cqw,9.5rem)]"
              : "text-[length:min(23cqw,5.5rem)] @2xl:text-[length:min(21cqw,11.5rem)]",
          )}
        >
          {reference}
        </p>
        <div className="mt-3 flex flex-col gap-1 border-t-2 border-tag-line pt-3 @2xl:flex-row @2xl:justify-between @2xl:gap-8 @2xl:pt-9">
          <div className="min-w-0">
            <p className="text-lg font-bold break-words @2xl:text-3xl">
              {customerName}
            </p>
            {customerPhone ? (
              <p className="@2xl:mt-1 @2xl:text-lg">{customerPhone}</p>
            ) : null}
          </div>
          <p className="@2xl:hidden">
            Promised for {describeDayAndTime(promisedAt, timeZone, now)}
          </p>
          <div className="hidden shrink-0 @2xl:block">
            <p className="text-3xl font-bold">
              {describeShopDay(promisedAt, timeZone, now)},{" "}
              {formatShopClock(promisedAt, timeZone)}
            </p>
            <p className="mt-1 text-lg">
              Promised for {formatShopDate(promisedAt, timeZone)}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

function PaymentStatus({
  ticket: { payment, timeZone },
  isUncertain,
  now,
}: TicketNow & { isUncertain: boolean }) {
  if (payment) {
    return (
      <p aria-live="polite" className="text-lg font-semibold text-success">
        Paid{describeMethod(payment.method)} to {payment.staffName}{" "}
        {describePast(payment.recordedAt, timeZone, now)}
      </p>
    );
  }

  return (
    <p aria-live="polite" className="text-lg font-semibold">
      {isUncertain ? "Not known yet if this is paid" : "Not paid yet"}
    </p>
  );
}
