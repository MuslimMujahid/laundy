import { useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useState } from "react";
import {
  TICKET_LISTS,
  type TicketList as TicketListName,
} from "@/lib/services/api/tickets/tickets.api";
import { ticketQueryKeys } from "@/lib/services/api/tickets/tickets.queries";
import type { NoticedRecovery } from "@/lib/services/api/shop/shop.api";
import { cn } from "@/lib/utils/cn";
import { RecoveryNotice } from "@/components/shop/recovery-notice";
import { LIST_LABELS } from "./list-labels";
import { TicketList } from "./ticket-list";
import { TicketSearchForm } from "./ticket-search-form";
import { TicketSearchResults } from "./ticket-search-results";

type TicketBrowserProps = {
  list: TicketListName;
  membershipId: string;
  timeZone: string;
  recoveries: NoticedRecovery[];
};

/** The shop's ticket lists. While staff search, the results replace the list. */
export function TicketBrowser({
  list,
  membershipId,
  timeZone,
  recoveries,
}: TicketBrowserProps) {
  const queryClient = useQueryClient();

  // Only kept here. In the address or in storage it would show whom staff
  // looked for to the next person at this computer.
  const [query, setQuery] = useState<string | null>(null);

  const hasUnchecked = recoveries.some(
    ({ hasUncheckedTickets }) => hasUncheckedTickets,
  );

  const lists = TICKET_LISTS.filter(
    (name) => name !== "unchecked" || hasUnchecked || list === name,
  );

  return (
    <>
      <h1 className="text-2xl font-semibold">Tickets</h1>
      <RecoveryNotice recoveries={recoveries} timeZone={timeZone} />
      <TicketSearchForm
        isSearching={query !== null}
        onClear={() => setQuery(null)}
        onSearch={(newQuery) => {
          if (newQuery === query) {
            void queryClient.invalidateQueries({
              queryKey: ticketQueryKeys.search({ membershipId, query }),
            });
          }

          setQuery(newQuery);
        }}
      />
      {query === null ? (
        <>
          <nav aria-label="Ticket lists" className="flex flex-wrap gap-2">
            {lists.map((name) => (
              <Link
                key={name}
                to="/tickets"
                search={{ list: name === "unfinished" ? undefined : name }}
                activeOptions={{ exact: true }}
                className={cn(
                  "rounded-4xl border bg-background px-3 py-1.5 text-sm font-medium outline-none hover:bg-muted focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30",
                  name === list &&
                    "border-primary bg-primary text-primary-foreground hover:bg-primary/80",
                )}
              >
                {LIST_LABELS[name].title}
              </Link>
            ))}
          </nav>
          <TicketList
            key={list}
            list={list}
            membershipId={membershipId}
            timeZone={timeZone}
          />
        </>
      ) : (
        <TicketSearchResults
          key={query}
          query={query}
          membershipId={membershipId}
          timeZone={timeZone}
        />
      )}
    </>
  );
}
