import { useInfiniteQuery } from "@tanstack/react-query";
import { useLayoutEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { useIsOnline } from "@/lib/hooks/use-is-online";
import { isRefused } from "@/lib/services/api/api";
import type { TicketList as TicketListName } from "@/lib/services/api/tickets/tickets.api";
import { ticketListQueryOptions } from "@/lib/services/api/tickets/tickets.queries";
import { formatShopTime } from "@/lib/utils/shop-time";
import { LIST_LABELS } from "./list-labels";
import { LoadFailure } from "@/components/shop/load-failure";
import { StaleNotice } from "@/components/shop/stale-notice";
import { TicketListItem } from "./ticket-list-item";
import { TicketSection } from "./ticket-section";

type TicketListProps = {
  list: TicketListName;
  membershipId: string;
  timeZone: string;
};

export function TicketList({ list, membershipId, timeZone }: TicketListProps) {
  const listQuery = useInfiniteQuery(
    ticketListQueryOptions({ list, membershipId }),
  );

  const isOnline = useIsOnline();
  const itemsRef = useRef<HTMLUListElement>(null);
  const showMoreRef = useRef<HTMLButtonElement>(null);
  const firstNewIndex = useRef<number | null>(null);

  const pages = isRefused(listQuery.error) ? undefined : listQuery.data?.pages;
  const pageCount = pages?.length ?? 0;
  const { title, empty } = LIST_LABELS[list];

  // Continues at the first ticket that "Show more" added. The button itself is
  // gone after the last page, and would take the keyboard focus with it.
  useLayoutEffect(() => {
    const index = firstNewIndex.current;
    const { activeElement } = document;

    firstNewIndex.current = null;

    const items = itemsRef.current;

    // Unless staff have already gone somewhere else.
    if (
      index !== null &&
      (activeElement === showMoreRef.current ||
        activeElement === items?.closest("section"))
    ) {
      items?.querySelectorAll("a")[index]?.focus();
    }
  }, [pageCount]);

  // A ticket can move to the next page between two requests, so it's possible
  // to receive it twice.
  const tickets = [
    ...new Map(
      pages?.flatMap(({ data }) => data).map((ticket) => [ticket.id, ticket]),
    ).values(),
  ];

  const total = pages?.at(-1)?.pagination.total ?? 0;

  // The whole list is only as fresh as its oldest page.
  const confirmedAt = Math.min(
    ...(pages ?? []).map((page) => page.confirmedAt),
  );

  // While a first load is retried, the query forgets that it ever failed.
  const hasFailed = !pages && listQuery.errorUpdateCount > 0;

  async function showMore() {
    firstNewIndex.current = tickets.length;

    const { isError } = await listQuery.fetchNextPage();

    // The list may have changed since the earlier pages were loaded, and a
    // ticket that moved to one of them would be missing.
    if (!isError) {
      void listQuery.refetch();
    }
  }

  return (
    <TicketSection title={title}>
      {pages && (!isOnline || listQuery.isError) ? (
        <StaleNotice confirmedAt={confirmedAt} timeZone={timeZone} />
      ) : null}

      {pages ? (
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <p role="status" className="font-medium">
            {tickets.length === 0
              ? empty
              : `Showing ${tickets.length} of ${total}`}
          </p>
          <p className="text-sm text-muted-foreground">
            Checked {formatShopTime(confirmedAt, timeZone)}
          </p>
        </div>
      ) : null}

      {tickets.length > 0 ? (
        <ul ref={itemsRef} className="flex flex-col gap-3">
          {tickets.map((ticket) => (
            <TicketListItem key={ticket.id} ticket={ticket} />
          ))}
        </ul>
      ) : null}

      {pages && listQuery.hasNextPage ? (
        <Button
          ref={showMoreRef}
          variant="outline"
          className="self-start"
          focusableWhenDisabled
          disabled={listQuery.isFetchingNextPage}
          onClick={() => void showMore()}
        >
          {listQuery.isFetchingNextPage ? "Loading…" : "Show more"}
        </Button>
      ) : null}

      {hasFailed || (!pages && !isOnline) ? (
        <LoadFailure
          title="Couldn't load the list"
          error={listQuery.error}
          isRetrying={listQuery.isFetching}
          onRetry={() => void listQuery.refetch()}
        />
      ) : null}

      {!pages && !hasFailed && isOnline ? (
        <p aria-busy="true">Loading tickets…</p>
      ) : null}
    </TicketSection>
  );
}
