import { useQuery } from "@tanstack/react-query";
import { useRef } from "react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useFocusRecovery } from "@/lib/hooks/use-focus-recovery";
import { useIsOnline } from "@/lib/hooks/use-is-online";
import { getErrorStatus, isRefused, toApiError } from "@/lib/services/api/api";
import type { ShopSession } from "@/lib/services/api/shop/shop.api";
import type { Ticket } from "@/lib/services/api/tickets/tickets.api";
import { ticketQueryOptions } from "@/lib/services/api/tickets/tickets.queries";
import { StaleNotice } from "@/components/shop/stale-notice";
import { TicketCollection } from "./ticket-collection";
import {
  CancelledNotice,
  TicketCorrections,
  useOrderChange,
} from "./ticket-corrections";
import { TicketCheck, useCheckChange } from "./ticket-check";
import { TicketDetails } from "./ticket-details";
import { TicketHistory } from "./ticket-history";
import { TicketHolds, useHoldChange } from "./ticket-holds";
import { TicketPayment } from "./ticket-payment";
import { TicketProgress } from "./ticket-progress";

type TicketViewProps = {
  reference: string;
  membershipId: string;
  /** Whether this person may start, finish and reopen services here. */
  canChangeProgress: boolean;
  /** Whether this person takes payments here. */
  isCounterStaff: boolean;
  /** Whether this is the owner, in a session at the shop. */
  isOwnerAtShop: boolean;
  shop: Pick<ShopSession["shop"], "id" | "operatingMode">;
};

export function TicketView({ reference, ...person }: TicketViewProps) {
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
            <StaleNotice
              confirmedAt={ticketQuery.dataUpdatedAt}
              timeZone={ticket.timeZone}
            />
          ) : null}
          <TicketWork ticket={ticket} {...person} />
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

/** Whether a change was sent, but not yet known to be saved or refused. */
function isUncertain({ step }: { step: string }): boolean {
  return step === "saving" || step === "unknown";
}

type TicketWorkProps = Omit<TicketViewProps, "reference"> & { ticket: Ticket };

/** What people do with the ticket. */
function TicketWork({
  ticket,
  membershipId,
  canChangeProgress,
  isCounterStaff,
  isOwnerAtShop,
  shop,
}: TicketWorkProps) {
  const holdChange = useHoldChange(ticket, membershipId);
  const orderChange = useOrderChange(ticket, membershipId);
  const checkChange = useCheckChange(ticket, membershipId);

  const orderState = orderChange.state;
  const isOrderUncertain = isUncertain(orderState);

  const isCancelUncertain =
    isOrderUncertain &&
    "change" in orderState &&
    orderState.change.lines === undefined;

  const noticeRef = useRef<HTMLDivElement>(null);
  const focusHandlers = useFocusRecovery(noticeRef);

  // In any other shop, these changes go through the designated phone.
  const isWebOnly = shop.operatingMode === "web";
  const counterWork = { ticket, isCounterStaff, shop, membershipId };

  return (
    <div className="flex flex-col gap-6" {...focusHandlers}>
      <CancelledNotice ref={noticeRef} ticket={ticket} />
      <TicketCheck
        ticket={ticket}
        change={checkChange}
        canCheck={isWebOnly && isOwnerAtShop}
        isWebOnly={isWebOnly}
      />
      <TicketProgress
        ticket={ticket}
        membershipId={membershipId}
        canChange={
          canChangeProgress &&
          !ticket.collection &&
          !ticket.cancellation &&
          !ticket.recovery
        }
        isCancelUncertain={isCancelUncertain}
      />
      <TicketPayment {...counterWork} isTotalUncertain={isOrderUncertain} />
      <TicketHolds
        ticket={ticket}
        change={holdChange}
        canHold={isWebOnly && (isCounterStaff || isOwnerAtShop)}
        canSettle={isWebOnly && isOwnerAtShop}
      />
      {ticket.cancellation ? null : (
        <TicketCollection
          {...counterWork}
          isHoldUncertain={isUncertain(holdChange.state)}
        />
      )}
      {isOwnerAtShop ? (
        <TicketCorrections
          ticket={ticket}
          change={orderChange}
          isWebOnly={isWebOnly}
        />
      ) : null}
    </div>
  );
}
