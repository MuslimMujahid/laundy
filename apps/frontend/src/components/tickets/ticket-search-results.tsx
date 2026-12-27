import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { useIsOnline } from "@/lib/hooks/use-is-online";
import { useNow } from "@/lib/hooks/use-now";
import { t } from "@/lib/i18n";
import { isRefused } from "@/lib/services/api/api";
import { ticketSearchQueryOptions } from "@/lib/services/api/tickets/tickets.queries";
import { cn } from "@/lib/utils/cn";
import { LoadFailure } from "@/components/shop/load-failure";
import { StaleNotice } from "@/components/shop/stale-notice";
import { TicketListItem } from "./ticket-list-item";
import { TicketSection } from "./ticket-section";

type TicketSearchResultsProps = {
  query: string;
  membershipId: string;
  timeZone: string;
  /** Beside the title. */
  children: ReactNode;
};

function describeMatches(shown: number, total: number): string {
  if (total === 0) {
    return t("No ticket matches. Check the spelling, or the label on the bag.");
  }

  return shown < total
    ? t(
        "Showing the newest {count} of {total} matches. Type more to find the right one.",
        { count: shown, total },
      )
    : total === 1
      ? t("1 match, newest first")
      : t("{count} matches, newest first", { count: total });
}

export function TicketSearchResults({
  query,
  membershipId,
  timeZone,
  children,
}: TicketSearchResultsProps) {
  const searchQuery = useQuery(
    ticketSearchQueryOptions({ membershipId, query }),
  );

  const isOnline = useIsOnline();
  const now = useNow().wall;
  const found = isRefused(searchQuery.error) ? undefined : searchQuery.data;
  // While a first load is retried, the query forgets that it ever failed.
  const hasFailed = !found && searchQuery.errorUpdateCount > 0;

  return (
    <TicketSection
      title={t("Results for “{query}”", { query })}
      action={children}
    >
      {found && (!isOnline || searchQuery.isError) ? (
        <div className="p-4">
          <StaleNotice
            confirmedAt={searchQuery.dataUpdatedAt}
            timeZone={timeZone}
          />
        </div>
      ) : null}

      <p
        role="status"
        className={cn(
          "px-4 py-3 sm:px-6",
          found && found.data.length > 0
            ? "border-b text-sm text-muted-foreground"
            : "font-medium",
        )}
      >
        {!found && !hasFailed && isOnline ? t("Searching…") : null}
        {found
          ? describeMatches(found.data.length, found.pagination.total)
          : null}
      </p>

      {found && found.data.length > 0 ? (
        <ul>
          {found.data.map((ticket) => (
            <TicketListItem
              key={ticket.id}
              ticket={ticket}
              found={ticket}
              now={now}
            />
          ))}
        </ul>
      ) : null}

      {hasFailed || (!found && !isOnline) ? (
        <div className="px-4 pb-4">
          <LoadFailure
            title={t("Couldn't search")}
            error={searchQuery.error}
            isRetrying={searchQuery.isFetching}
            onRetry={() => void searchQuery.refetch()}
          />
        </div>
      ) : null}
    </TicketSection>
  );
}
