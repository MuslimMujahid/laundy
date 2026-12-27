import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { CheckIcon } from "lucide-react";
import { useEffect, useLayoutEffect, useRef } from "react";
import { TagHole } from "@/components/brand/tag-hole";
import { singlePress } from "@/components/forms/single-press";
import { describeMethod } from "@/components/payments/payment-labels";
import {
  BOTH_PAPERS,
  PaperButton,
  usePaperPrint,
} from "@/components/nota/print-papers";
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

const BLOCKED_REASON_ID = "saved-ticket-blocked-reason";

type SavedTicketProps = {
  /** The ticket as it was when the save was confirmed. */
  savedTicket: Ticket;
  /** When that was, in milliseconds. */
  confirmedAt: number;
  shop: Pick<ShopSession["shop"], "name" | "operatingMode">;
  /** Whether staff saved it to have both papers. */
  printsAtOnce: boolean;
  onNewTicket: () => void;
};

/** What staff see right after a ticket is saved. */
export function SavedTicket({
  savedTicket,
  confirmedAt,
  shop,
  printsAtOnce,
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
  const paper = usePaperPrint({ ticket, shopName: shop.name });
  const { print } = paper;

  const headingRef = useRef<HTMLHeadingElement>(null);
  const focusHandlers = useFocusRecovery(headingRef);

  // The form that had the focus is gone. No button gets it instead, so that a
  // second press of Enter does nothing.
  useLayoutEffect(() => headingRef.current?.focus(), []);

  const hasStarted = useRef(false);

  useEffect(() => {
    if (printsAtOnce && !hasStarted.current) {
      hasStarted.current = true;
      void print(BOTH_PAPERS);
    }
  }, [printsAtOnce, print]);

  const isOnPaper =
    (printsAtOnce || paper.hasPrinted) && paper.failure === null;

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

      <SavedTag ticket={ticket} now={now} isOnPaper={isOnPaper} />

      <div className="flex flex-col gap-5">
        <div className="flex flex-col gap-4 rounded-lg bg-card p-4 lg:p-8 lg:pb-6">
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
          <PaymentStatus ticket={ticket} now={now} />
          <TicketMessages ticket={ticket} now={now} />
          {ticket.payment || shop.operatingMode === "web" ? null : (
            <p>Payments are recorded on this shop&apos;s designated phone.</p>
          )}
        </div>

        <div className="flex flex-col gap-3">
          <Button size="lg" {...singlePress(onNewTicket)}>
            New ticket
          </Button>
          <div className="flex flex-wrap gap-3">
            <PaperButton
              print={paper}
              papers={BOTH_PAPERS}
              size="lg"
              className="flex-1"
              aria-describedby={BLOCKED_REASON_ID}
            >
              {isOnPaper ? "Print again" : "Print papers"}
            </PaperButton>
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
            {isOnline
              ? null
              : "Disconnected. Nothing can be printed until the connection is back."}
          </p>
          <p role="status" className="empty:absolute">
            {paper.failure}
          </p>
        </div>
      </div>
      {paper.sheet}
    </div>
  );
}

type TicketNow = { ticket: Ticket; now: number };

/**
 * As large as it can be. Without paper, staff copy it from here to the bag, and
 * this page can't know whether the printer worked.
 */
function SavedTag({
  ticket: { reference, customerName, customerPhone, promisedAt, timeZone },
  now,
  isOnPaper,
}: TicketNow & { isOnPaper: boolean }) {
  return (
    <div className="@container">
      <div className="tag-shape-top relative px-5 pt-15 pb-3 @2xl:tag-shape @2xl:py-12 @2xl:pr-13 @2xl:pl-23 @2xl:[--tag-cut:2.25rem]">
        <TagHole className="top-6 left-1/2 -translate-x-1/2 @2xl:top-1/2 @2xl:left-6.5 @2xl:translate-x-0 @2xl:-translate-y-1/2" />
        <p className="text-lg font-semibold @2xl:text-xl">
          {isOnPaper
            ? "One paper on the bag, one for the customer"
            : "Write this on the bag"}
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

function PaymentStatus({ ticket: { payment, timeZone }, now }: TicketNow) {
  return payment ? (
    <p aria-live="polite" className="text-lg font-semibold text-success">
      Paid{describeMethod(payment.method)} to {payment.staffName}{" "}
      {describePast(payment.recordedAt, timeZone, now)}
    </p>
  ) : (
    <p aria-live="polite" className="text-lg font-semibold">
      Not paid yet
    </p>
  );
}
