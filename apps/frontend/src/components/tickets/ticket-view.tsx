import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { Loading } from "@/components/brand/loading";
import { StaleNotice } from "@/components/shop/stale-notice";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { useIsOnline } from "@/lib/hooks/use-is-online";
import { useNow } from "@/lib/hooks/use-now";
import { t } from "@/lib/i18n";
import { getErrorStatus, isRefused, toApiError } from "@/lib/services/api/api";
import {
  lastChangeTime,
  refreshTicketLists,
  ticketQueryOptions,
} from "@/lib/services/api/tickets/tickets.queries";
import { BagTag } from "./bag-tag";
import { TicketWork, type TicketPerson } from "./ticket-work";

type TicketViewProps = TicketPerson & { reference: string };

/** One ticket, and what this person can do with it. */
export function TicketView({ reference, ...person }: TicketViewProps) {
  const ticketQuery = useQuery(ticketQueryOptions(reference));
  const isOnline = useIsOnline();
  const now = useNow().wall;

  useListsInStep(
    ticketQuery.data ? lastChangeTime(ticketQuery.data.data) : null,
  );

  // An answer such as 404 or 403 replaces the ticket shown before. Without an
  // answer, the last confirmed ticket is still the best information.
  if (ticketQuery.data && !isRefused(ticketQuery.error)) {
    const ticket = ticketQuery.data.data;

    return (
      <>
        <BagTag ticket={ticket} now={now} />
        {!isOnline || ticketQuery.isError ? (
          <StaleNotice
            confirmedAt={ticketQuery.dataUpdatedAt}
            timeZone={ticket.timeZone}
          />
        ) : null}
        <TicketWork ticket={ticket} {...person} />
      </>
    );
  }

  if (ticketQuery.isError) {
    const isMissing = getErrorStatus(ticketQuery.error) === 404;

    return (
      <Alert variant={isMissing ? "default" : "destructive"}>
        <AlertTitle>
          {isMissing
            ? t("No ticket has the reference {reference}", { reference })
            : t("Couldn't load the ticket")}
        </AlertTitle>
        <AlertDescription>
          {isMissing
            ? t("Check the label on the bag, then search again.")
            : toApiError(ticketQuery.error, t("Please try again")).message}
        </AlertDescription>
      </Alert>
    );
  }

  return (
    <Loading>
      {isOnline
        ? t("Loading ticket…")
        : t("Disconnected. Waiting for the network…")}
    </Loading>
  );
}

/**
 * Loads the lists beside the ticket again once it has changed, so that both say
 * the same. The change can also be a colleague's, or one whose reply was lost.
 */
function useListsInStep(changedAt: number | null) {
  const queryClient = useQueryClient();
  const lastChangedAt = useRef(changedAt);

  useEffect(() => {
    const before = lastChangedAt.current;

    lastChangedAt.current = changedAt;

    if (before !== null && before !== changedAt) {
      void refreshTicketLists(queryClient);
    }
  }, [changedAt, queryClient]);
}
