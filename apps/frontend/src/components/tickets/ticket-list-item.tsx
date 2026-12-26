import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import type {
  FoundTicket,
  ListedTicket,
} from "@/lib/services/api/tickets/tickets.api";
import { formatShopTime } from "@/lib/utils/shop-time";
import { TicketCard, TicketFact } from "./ticket-card";

type TicketListItemProps = {
  ticket: ListedTicket;
  /** More details about the ticket, as `TicketFact`s. */
  children?: ReactNode;
};

export function TicketListItem({ ticket, children }: TicketListItemProps) {
  return (
    <TicketCard
      title={
        <Link
          to="/tickets/$reference"
          params={{ reference: ticket.reference }}
          className="font-medium underline underline-offset-4"
        >
          {ticket.reference} · {ticket.customerName}
        </Link>
      }
      ticket={ticket}
      isOverdue={ticket.isOverdue}
      since={ticket.cancelledAt ?? ticket.collectedAt ?? ticket.readyAt}
    >
      {children}
    </TicketCard>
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
