import { useQuery } from "@tanstack/react-query";
import { useIsOnline } from "@/lib/hooks/use-is-online";
import { isRefused } from "@/lib/services/api/api";
import { ticketSearchQueryOptions } from "@/lib/services/api/tickets/tickets.queries";
import { LoadFailure } from "@/components/shop/load-failure";
import { StaleNotice } from "@/components/shop/stale-notice";
import { FoundTicketItem } from "./ticket-list-item";
import { TicketSection } from "./ticket-section";

type TicketSearchResultsProps = {
  query: string;
  membershipId: string;
  timeZone: string;
};

function describeMatches(shown: number, total: number): string {
  if (total === 0) {
    return "No ticket matches. Check the spelling, or the label on the bag.";
  }

  return shown < total
    ? `Showing the newest ${shown} of ${total} matches. Type more to find the right one.`
    : `${total} ${total === 1 ? "match" : "matches"}, newest first`;
}

export function TicketSearchResults({
  query,
  membershipId,
  timeZone,
}: TicketSearchResultsProps) {
  const searchQuery = useQuery(
    ticketSearchQueryOptions({ membershipId, query }),
  );

  const isOnline = useIsOnline();
  const found = isRefused(searchQuery.error) ? undefined : searchQuery.data;
  // While a first load is retried, the query forgets that it ever failed.
  const hasFailed = !found && searchQuery.errorUpdateCount > 0;

  return (
    <TicketSection title={`Results for “${query}”`}>
      {found && (!isOnline || searchQuery.isError) ? (
        <StaleNotice
          confirmedAt={searchQuery.dataUpdatedAt}
          timeZone={timeZone}
        />
      ) : null}

      <p role="status">
        {!found && !hasFailed && isOnline ? "Searching…" : null}
        {found
          ? describeMatches(found.data.length, found.pagination.total)
          : null}
      </p>

      {found && found.data.length > 0 ? (
        <ul className="flex flex-col gap-3">
          {found.data.map((ticket) => (
            <FoundTicketItem key={ticket.id} ticket={ticket} />
          ))}
        </ul>
      ) : null}

      {hasFailed || (!found && !isOnline) ? (
        <LoadFailure
          title="Couldn't search"
          error={searchQuery.error}
          isRetrying={searchQuery.isFetching}
          onRetry={() => void searchQuery.refetch()}
        />
      ) : null}
    </TicketSection>
  );
}
