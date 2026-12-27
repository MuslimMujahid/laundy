import { useId } from "react";
import {
  describeWarnings,
  describeWork,
} from "@/components/tickets/describe-work";
import { t } from "@/lib/i18n";
import type {
  OverviewList,
  OverviewTicket,
} from "@/lib/services/api/overview/overview.api";
import { cn } from "@/lib/utils/cn";

type OverviewTicketsProps = {
  title: string;
  description?: string;
  list: OverviewList;
  empty?: string;
  isUrgent?: boolean;
  now: number;
  /** When the ticket is due, or since when it waits. */
  describeTime: (ticket: OverviewTicket) => string | null;
};

/** One of the lists, under its number. */
export function OverviewTickets({
  title,
  description,
  list: { total, tickets },
  empty,
  isUrgent = false,
  now,
  describeTime,
}: OverviewTicketsProps) {
  const titleId = useId();
  const isAlarming = isUrgent && total > 0;

  return (
    <section aria-labelledby={titleId} className="overflow-hidden soft-card">
      <div
        className={cn(
          "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 px-4 py-4 lg:grid-cols-1 lg:pt-6",
          isAlarming && "text-destructive",
        )}
      >
        <p
          aria-hidden="true"
          className="col-start-2 row-start-1 text-2xl font-bold tabular-nums lg:col-start-1 lg:text-4xl"
        >
          {total}
        </p>
        <h2
          id={titleId}
          className="col-start-1 row-start-1 text-lg font-semibold lg:row-start-2"
        >
          {title}
        </h2>
        {description ? (
          <p className="col-span-full mt-1 text-sm text-muted-foreground">
            {description}
          </p>
        ) : null}
      </div>
      {/* Read aloud when it changes. The number itself isn't. */}
      <p role="status" className="sr-only">
        {title}: {total}
      </p>
      {total === 0 ? <p className="border-t px-4 py-5">{empty}</p> : null}
      {tickets.length > 0 ? (
        <ul className="divide-y border-t">
          {tickets.map((ticket) => (
            <OverviewRow
              key={ticket.reference}
              ticket={ticket}
              time={describeTime(ticket)}
              isLate={isUrgent || ticket.isLateForDelivery}
              now={now}
            />
          ))}
        </ul>
      ) : null}
      {tickets.length > 0 && tickets.length < total ? (
        <p className="border-t px-4 py-3 text-sm text-muted-foreground">
          {t("Showing {count} of {total}", { count: tickets.length, total })}
        </p>
      ) : null}
    </section>
  );
}

type OverviewRowProps = {
  ticket: OverviewTicket;
  time: string | null;
  isLate: boolean;
  now: number;
};

function OverviewRow({ ticket, time, isLate, now }: OverviewRowProps) {
  const warnings = describeWarnings(ticket).join(", ");

  return (
    <li className="flex items-center gap-4 px-4 py-3">
      <span className="flex h-8 min-w-21 shrink-0 items-center justify-center rounded-full bg-tag px-3 font-bold">
        {ticket.reference}
      </span>{" "}
      <div className="min-w-0">
        <p className="break-words">
          {ticket.status === "ready"
            ? t("Ready")
            : describeWork(ticket, now)}{" "}
        </p>
        <p className="text-sm">
          {warnings ? (
            <span className="font-semibold text-destructive">{warnings} </span>
          ) : null}
          {time ? (
            <span
              className={
                isLate
                  ? "font-semibold text-destructive"
                  : "text-muted-foreground"
              }
            >
              {time}
            </span>
          ) : null}
        </p>
      </div>
    </li>
  );
}
