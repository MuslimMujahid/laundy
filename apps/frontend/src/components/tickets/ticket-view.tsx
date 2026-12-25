import { useQuery } from "@tanstack/react-query";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useIsOnline } from "@/lib/hooks/use-is-online";
import { getErrorStatus, isRefused, toApiError } from "@/lib/services/api/api";
import type { ShopSession } from "@/lib/services/api/shop/shop.api";
import { ticketQueryOptions } from "@/lib/services/api/tickets/tickets.queries";
import { StaleTicketNotice } from "./stale-ticket-notice";
import { TicketCollection } from "./ticket-collection";
import { TicketDetails } from "./ticket-details";
import { TicketHistory } from "./ticket-history";
import { TicketPayment } from "./ticket-payment";
import { TicketProgress } from "./ticket-progress";

type TicketViewProps = {
  reference: string;
  membershipId: string;
  /** Whether this person may start, finish and reopen services here. */
  canChangeProgress: boolean;
  /** Whether this person takes payments here. */
  isCounterStaff: boolean;
  shop: Pick<ShopSession["shop"], "id" | "operatingMode">;
};

export function TicketView({
  reference,
  membershipId,
  canChangeProgress,
  isCounterStaff,
  shop,
}: TicketViewProps) {
  const ticketQuery = useQuery(ticketQueryOptions(reference));
  const isOnline = useIsOnline();

  // An answer such as 404 or 403 replaces the ticket shown before. Without an
  // answer, the last confirmed ticket is still the best information.
  if (ticketQuery.data && !isRefused(ticketQuery.error)) {
    const ticket = ticketQuery.data.data;

    return (
      <Card>
        <CardHeader>
          <CardTitle>
            <h1 className="text-2xl">Ticket {ticket.reference}</h1>
          </CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-6">
          {!isOnline || ticketQuery.isError ? (
            <StaleTicketNotice
              confirmedAt={ticketQuery.dataUpdatedAt}
              timeZone={ticket.timeZone}
            />
          ) : null}
          <TicketProgress
            ticket={ticket}
            membershipId={membershipId}
            canChange={canChangeProgress && !ticket.collection}
          />
          <TicketPayment
            ticket={ticket}
            isCounterStaff={isCounterStaff}
            shop={shop}
            membershipId={membershipId}
          />
          <TicketCollection
            ticket={ticket}
            isCounterStaff={isCounterStaff}
            shop={shop}
            membershipId={membershipId}
          />
          <TicketDetails ticket={ticket} />
          <TicketHistory ticket={ticket} />
        </CardContent>
      </Card>
    );
  }

  if (ticketQuery.isError) {
    const isMissing = getErrorStatus(ticketQuery.error) === 404;

    return (
      <Alert variant={isMissing ? "default" : "destructive"}>
        <AlertTitle>
          {isMissing
            ? `No ticket has the reference ${reference}`
            : "Couldn't load the ticket"}
        </AlertTitle>
        <AlertDescription>
          {isMissing
            ? "Check the label on the bag, then search again."
            : toApiError(ticketQuery.error, "Please try again").message}
        </AlertDescription>
      </Alert>
    );
  }

  return (
    <p aria-busy="true">
      {isOnline ? "Loading ticket…" : "Disconnected. Waiting for the network…"}
    </p>
  );
}
