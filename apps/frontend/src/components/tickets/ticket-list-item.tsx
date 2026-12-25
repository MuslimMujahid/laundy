import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import type {
  FoundTicket,
  ListedTicket,
} from "@/lib/services/api/tickets/tickets.api";
import { formatShopTime } from "@/lib/utils/shop-time";
import { STATUS_LABELS } from "./progress-labels";

type TicketListItemProps = {
  ticket: ListedTicket;
  /** More details about the ticket, as `TicketFact`s. */
  children?: ReactNode;
};

export function TicketListItem({ ticket, children }: TicketListItemProps) {
  const since = ticket.cancelledAt ?? ticket.collectedAt ?? ticket.readyAt;

  // Nobody works on a cancelled order any more.
  const unfinished = ticket.cancelledAt ? [] : ticket.unfinishedServices;

  return (
    <li className="flex flex-col gap-2 rounded-lg border bg-background p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          to="/tickets/$reference"
          params={{ reference: ticket.reference }}
          className="font-medium underline underline-offset-4"
        >
          {ticket.reference} · {ticket.customerName}
        </Link>
        <span className="flex gap-2">
          {ticket.isOnHold ? <WarningBadge>On hold</WarningBadge> : null}
          {ticket.isOverdue ? <WarningBadge>Overdue</WarningBadge> : null}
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

/** A found ticket, with what tells it apart from a namesake's. */
export function FoundTicketItem({ ticket }: { ticket: FoundTicket }) {
  return (
    <TicketListItem ticket={ticket}>
      {ticket.customerPhone ? (
        <TicketFact name="Phone">{ticket.customerPhone}</TicketFact>
      ) : null}
      <TicketFact name="Taken in">
        {formatShopTime(ticket.intakeAt, ticket.timeZone)}
      </TicketFact>
    </TicketListItem>
  );
}

function WarningBadge({ children }: { children: string }) {
  return (
    <span className="rounded-4xl bg-destructive/10 px-2.5 py-0.5 text-sm font-medium text-destructive">
      {children}
    </span>
  );
}

function TicketFact({ name, children }: { name: string; children: ReactNode }) {
  return (
    <>
      <dt className="text-muted-foreground">{name}</dt>
      <dd>{children}</dd>
    </>
  );
}
