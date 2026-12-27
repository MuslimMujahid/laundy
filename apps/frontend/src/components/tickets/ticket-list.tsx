import { useInfiniteQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Loading } from "@/components/brand/loading";
import { Button } from "@/components/ui/button";
import { useIsOnline } from "@/lib/hooks/use-is-online";
import { useNow } from "@/lib/hooks/use-now";
import { t } from "@/lib/i18n";
import { isRefused } from "@/lib/services/api/api";
import type { TicketList as TicketListName } from "@/lib/services/api/tickets/tickets.api";
import {
  refreshTicketLists,
  ticketListQueryOptions,
} from "@/lib/services/api/tickets/tickets.queries";
import { cn } from "@/lib/utils/cn";
import {
  shopDaysFromNow,
  formatShopClock,
  formatShopTime,
} from "@/lib/utils/shop-time";
import { LIST_LABELS } from "./list-labels";
import { LoadFailure } from "@/components/shop/load-failure";
import { StaleNotice } from "@/components/shop/stale-notice";
import { TicketListItem } from "./ticket-list-item";
import { TicketSection } from "./ticket-section";

type TicketListProps = {
  list: TicketListName;
  membershipId: string;
  timeZone: string;
  /** Null while it isn't known. */
  onTotalChange: (total: number | null) => void;
};

export function TicketList({
  list,
  membershipId,
  timeZone,
  onTotalChange,
}: TicketListProps) {
  const listQuery = useInfiniteQuery(
    ticketListQueryOptions({ list, membershipId }),
  );

  const queryClient = useQueryClient();
  const isOnline = useIsOnline();
  const now = useNow().wall;
  const [isRefreshing, setIsRefreshing] = useState(false);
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

  const total = pages?.at(-1)?.pagination.total ?? null;

  useEffect(() => onTotalChange(total), [total, onTotalChange]);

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

  async function refresh() {
    setIsRefreshing(true);
    await refreshTicketLists(queryClient);
    setIsRefreshing(false);
  }

  return (
    <TicketSection title={title()} isTitleHidden>
      {pages && (!isOnline || listQuery.isError) ? (
        <div className="p-4">
          <StaleNotice confirmedAt={confirmedAt} timeZone={timeZone} />
        </div>
      ) : null}

      {tickets.length > 0 ? (
        <ul ref={itemsRef}>
          {tickets.map((ticket) => (
            <TicketListItem key={ticket.id} ticket={ticket} now={now} />
          ))}
        </ul>
      ) : null}

      {pages ? (
        <p
          role="status"
          className={cn(
            "px-4 pt-4 sm:px-6",
            tickets.length === 0 ? "font-medium" : "text-sm",
            // The tab says so too, unless some of them aren't here yet.
            tickets.length > 0 && tickets.length === total && "sr-only",
          )}
        >
          {tickets.length === 0
            ? empty()
            : t("Showing {count} of {total}", {
                count: tickets.length,
                total: total ?? "",
              })}
        </p>
      ) : null}

      {pages && listQuery.hasNextPage ? (
        <Button
          ref={showMoreRef}
          variant="outline"
          className="mx-4 mt-3 self-start sm:mx-6"
          focusableWhenDisabled
          disabled={listQuery.isFetchingNextPage}
          onClick={() => void showMore()}
        >
          {listQuery.isFetchingNextPage ? t("Loading…") : t("Show more")}
        </Button>
      ) : null}

      {pages ? (
        <div className="flex items-center justify-between gap-4 px-4 py-3 text-sm sm:px-6">
          <p className="text-muted-foreground">
            {t("Checked {time}", {
              time: describeCheck(confirmedAt, timeZone, now),
            })}
          </p>
          <Button
            variant="link"
            size="inline"
            className="text-sm"
            focusableWhenDisabled
            disabled={isRefreshing}
            onClick={() => void refresh()}
          >
            {isRefreshing ? t("Refreshing…") : t("Refresh now")}
          </Button>
        </div>
      ) : null}

      {hasFailed || (!pages && !isOnline) ? (
        <div className="p-4">
          <LoadFailure
            title={t("Couldn't load the list")}
            error={listQuery.error}
            isRetrying={listQuery.isFetching}
            onRetry={() => void listQuery.refetch()}
          />
        </div>
      ) : null}

      {!pages && !hasFailed && isOnline ? (
        <Loading>{t("Loading tickets…")}</Loading>
      ) : null}
    </TicketSection>
  );
}

function describeCheck(at: number, timeZone: string, now: number): string {
  return shopDaysFromNow(at, timeZone, now) === 0
    ? `${t("today")}, ${formatShopClock(at, timeZone)}`
    : formatShopTime(at, timeZone);
}
