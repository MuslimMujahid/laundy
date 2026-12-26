import type { ReactNode } from "react";
import type { ListedTicket } from "@/lib/services/api/tickets/tickets.api";
import { formatShopTime } from "@/lib/utils/shop-time";
import { STATUS_LABELS } from "./progress-labels";

type TicketCardProps = {
  title: ReactNode;
  ticket: Pick<
    ListedTicket,
    | "promisedAt"
    | "timeZone"
    | "status"
    | "isOnHold"
    | "isUnchecked"
    | "unfinishedServices"
  >;
  isOverdue: boolean;
  /** Since when the ticket has its status, if that is known. */
  since: string | null;
  /** More details about the ticket, as `TicketFact`s. */
  children?: ReactNode;
};

/** A ticket in a list. */
export function TicketCard({
  title,
  ticket,
  isOverdue,
  since,
  children,
}: TicketCardProps) {
  // Nobody works on a cancelled order any more.
  const unfinished =
    ticket.status === "cancelled" ? [] : ticket.unfinishedServices;

  return (
    <li className="flex flex-col gap-2 rounded-lg border bg-background p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        {title}
        <span className="flex flex-wrap gap-2">
          {ticket.isUnchecked ? <WarningBadge>Not checked</WarningBadge> : null}
          {ticket.isOnHold ? <WarningBadge>On hold</WarningBadge> : null}
          {isOverdue ? <WarningBadge>Overdue</WarningBadge> : null}
        </span>
      </div>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
        {children}
        <TicketFact name="Promised for">
          {formatShopTime(ticket.promisedAt, ticket.timeZone)}
        </TicketFact>
        <TicketFact name="Status">
          {STATUS_LABELS[ticket.status]}
          {since ? ` since ${formatShopTime(since, ticket.timeZone)}` : null}
        </TicketFact>
        {unfinished.length > 0 ? (
          <TicketFact name="Unfinished">{unfinished.join(", ")}</TicketFact>
        ) : null}
      </dl>
    </li>
  );
}

export function TicketFact({
  name,
  children,
}: {
  name: string;
  children: ReactNode;
}) {
  return (
    <>
      <dt className="text-muted-foreground">{name}</dt>
      <dd>{children}</dd>
    </>
  );
}

function WarningBadge({ children }: { children: string }) {
  return (
    <span className="rounded-4xl bg-destructive/10 px-2.5 py-0.5 text-sm font-medium text-destructive">
      {children}
    </span>
  );
}
