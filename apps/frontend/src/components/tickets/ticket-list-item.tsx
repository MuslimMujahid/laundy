import { Link } from "@tanstack/react-router";
import { CheckIcon, TriangleAlertIcon } from "lucide-react";
import { t } from "@/lib/i18n";
import type {
  FoundTicket,
  ListedTicket,
} from "@/lib/services/api/tickets/tickets.api";
import { cn } from "@/lib/utils/cn";
import { formatRupiah } from "@/lib/utils/pricing";
import {
  describeLateness,
  describeDayAndTime,
  describeShopDay,
  formatShopClock,
  shopDaysFromNow,
} from "@/lib/utils/shop-time";
import { describeWarnings, describeWork } from "./describe-work";

type TicketListItemProps = {
  ticket: ListedTicket;
  now: number;
  /** For a search result, what tells it apart from a namesake's. */
  found?: Pick<FoundTicket, "customerPhone">;
};

/** A ticket in a list. All of it leads to the ticket. */
export function TicketListItem({ ticket, now, found }: TicketListItemProps) {
  const { reference, customerName, totalIdr, isPaid, status, timeZone } =
    ticket;

  const warnings = describeWarnings(ticket);

  return (
    <li className="border-b">
      <Link
        to="/tickets/$reference"
        params={{ reference }}
        search={true}
        className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 px-4 py-4 hover:bg-accent focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring data-[status=active]:bg-tag-open sm:px-6"
      >
        <span className="min-w-0 break-words">
          <span className="font-bold whitespace-nowrap">{reference}</span>{" "}
          <span className="ml-1 font-medium">{customerName}</span>{" "}
        </span>
        <Promise ticket={ticket} now={now} />
        <span className="min-w-0 text-sm break-words text-muted-foreground">
          {warnings.length > 0 ? (
            <span className="mr-2 font-semibold text-destructive">
              <TriangleAlertIcon
                aria-hidden="true"
                className="mr-1 inline size-4 align-[-0.2em]"
              />
              {warnings.join(", ")}{" "}
            </span>
          ) : null}
          {describeWork(ticket, now)}{" "}
          {found ? (
            <span className="block">
              {found.customerPhone
                ? t("{phone}, taken in {time}", {
                    phone: found.customerPhone,
                    time: describeDayAndTime(ticket.intakeAt, timeZone, now),
                  })
                : t("Taken in {time}", {
                    time: describeDayAndTime(ticket.intakeAt, timeZone, now),
                  })}
            </span>
          ) : null}
        </span>
        <span className="text-right text-sm whitespace-nowrap text-muted-foreground">
          {formatRupiah(totalIdr)}{" "}
          {isPaid && status === "cancelled" ? (
            <span className="font-semibold text-foreground">
              {t("Given back")}
            </span>
          ) : isPaid ? (
            <span className="font-semibold text-success">
              <CheckIcon
                aria-hidden="true"
                className="mr-0.5 inline size-4 stroke-3 align-[-0.2em]"
              />
              {t("Paid")}
            </span>
          ) : (
            <span className="font-semibold text-foreground">
              {t("Not paid")}
            </span>
          )}
        </span>
      </Link>
    </li>
  );
}

/** What the customer expects next: finished laundry, or its delivery. */
function getNextMoment({
  status,
  promisedAt,
  isOverdue,
  deliverAt,
  isLateForDelivery,
}: ListedTicket) {
  const isFinished = status === "ready" || status === "out_for_delivery";

  return deliverAt !== null && (isFinished || isLateForDelivery)
    ? { at: deliverAt, isLate: isLateForDelivery, label: t("Planned") }
    : { at: promisedAt, isLate: isOverdue, label: t("Promised") };
}

/** When the customer comes, or how late the shop is. */
function Promise({ ticket, now }: { ticket: ListedTicket; now: number }) {
  const { timeZone } = ticket;
  const { at: promisedAt, isLate, label } = getNextMoment(ticket);
  const promisedMs = Date.parse(promisedAt);

  if (isLate) {
    return (
      <span className="text-right font-semibold whitespace-nowrap text-destructive">
        <TriangleAlertIcon
          aria-hidden="true"
          className="mr-1 inline size-4 align-[-0.15em]"
        />
        {describeLateness(now - promisedMs)}{" "}
      </span>
    );
  }

  const day = describeShopDay(promisedAt, timeZone, now);
  const hasPassed = promisedMs <= now;
  const isToday = shopDaysFromNow(promisedAt, timeZone, now) === 0;

  return (
    <span
      className={cn("text-right font-semibold", isToday && "whitespace-nowrap")}
    >
      {hasPassed ? `${label} ` : null}
      {hasPassed && isToday ? null : `${day} `}
      {formatShopClock(promisedAt, timeZone)}{" "}
    </span>
  );
}
