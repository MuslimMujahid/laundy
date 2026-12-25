import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { useIsOnline } from "@/lib/hooks/use-is-online";
import type { ShopSession } from "@/lib/services/api/shop/shop.api";
import type { Ticket } from "@/lib/services/api/tickets/tickets.api";
import { ticketQueryOptions } from "@/lib/services/api/tickets/tickets.queries";
import { StaleTicketNotice } from "./stale-ticket-notice";
import { TicketDetails } from "./ticket-details";
import { TicketPayment } from "./ticket-payment";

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
  const ticket = data.data;

  return (
    <Card>
      <CardHeader>
        <CardTitle role="status">
          <h1 className="text-2xl">Saved as {ticket.reference}</h1>
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-6">
        {isOnline && !isError ? null : (
          <StaleTicketNotice
            confirmedAt={dataUpdatedAt}
            timeZone={ticket.timeZone}
          />
        )}
        <TicketDetails ticket={ticket} />
        <TicketPayment
          ticket={ticket}
          isCounterStaff
          shop={shop}
          membershipId={membershipId}
        />
      </CardContent>
      <CardFooter>
        <Button autoFocus onClick={onNewTicket}>
          New ticket
        </Button>
      </CardFooter>
    </Card>
  );
}
