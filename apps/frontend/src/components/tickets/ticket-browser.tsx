import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { useTicketSearch } from "@/lib/hooks/use-ticket-search";
import { t } from "@/lib/i18n";
import { isRefused } from "@/lib/services/api/api";
import type { NoticedRecovery } from "@/lib/services/api/shop/shop.api";
import {
  TICKET_LISTS,
  type TicketList as TicketListName,
} from "@/lib/services/api/tickets/tickets.api";
import { ticketCountsQueryOptions } from "@/lib/services/api/tickets/tickets.queries";
import { cn } from "@/lib/utils/cn";
import { LIST_LABELS } from "./list-labels";
import { TicketList } from "./ticket-list";
import { SEARCH_FIELD_ID } from "./ticket-search-form";
import { TicketSearchResults } from "./ticket-search-results";

/** What stays free beside the open tab, in pixels. */
const TABS_MARGIN = 16;

type TicketBrowserProps = {
  list: TicketListName;
  membershipId: string;
  timeZone: string;
  recoveries: NoticedRecovery[];
  /** Whether new orders can be brought to the customer. */
  offersDelivery: boolean;
};

/** The shop's ticket lists. While staff search, the results replace the list. */
export function TicketBrowser({
  list,
  membershipId,
  timeZone,
  recoveries,
  offersDelivery,
}: TicketBrowserProps) {
  const { text, setText } = useTicketSearch(membershipId);

  if (text !== null) {
    return (
      <TicketSearchResults
        key={text}
        query={text}
        membershipId={membershipId}
        timeZone={timeZone}
      >
        <Button
          variant="link"
          size="inline"
          onClick={() => {
            setText(null);
            // This button disappears, and would take the focus along.
            document.getElementById(SEARCH_FIELD_ID)?.focus();
          }}
        >
          {t("Clear search")}
        </Button>
      </TicketSearchResults>
    );
  }

  const hasUnchecked = recoveries.some(
    ({ hasUncheckedTickets }) => hasUncheckedTickets,
  );

  return (
    <TicketLists
      list={list}
      lists={TICKET_LISTS.filter(
        (name) => name !== "unchecked" || hasUnchecked || list === name,
      )}
      offersDelivery={offersDelivery}
      membershipId={membershipId}
      timeZone={timeZone}
    />
  );
}

type TicketListsProps = Omit<TicketBrowserProps, "recoveries"> & {
  /** The lists that can be chosen. */
  lists: TicketListName[];
};

function TicketLists({
  list,
  lists: allLists,
  offersDelivery,
  membershipId,
  timeZone,
}: TicketListsProps) {
  const countsQuery = useQuery(ticketCountsQueryOptions(membershipId));

  // The open list knows its own number, which must not differ from the tab's.
  const [shownTotal, setShownTotal] = useState<number | null>(null);

  const counts = isRefused(countsQuery.error)
    ? undefined
    : countsQuery.data?.data;

  // Orders that already have a delivery keep it after the shop stops.
  const lists = allLists.filter(
    (name) =>
      name !== "deliveries" ||
      offersDelivery ||
      list === name ||
      (counts?.deliveries ?? 0) > 0,
  );

  const tabsRef = useRef<HTMLElement>(null);
  const hasCounts = counts !== undefined;

  // On a phone, the last tabs start outside the screen. Counts widen them.
  useEffect(() => {
    const tabs = tabsRef.current;
    const tab = tabs?.querySelector<HTMLElement>("[data-current]");

    if (tabs && tab) {
      const end = tab.offsetLeft - tabs.offsetLeft + tab.offsetWidth;

      tabs.scrollLeft = Math.max(0, end + TABS_MARGIN - tabs.clientWidth);
    }
  }, [list, hasCounts, shownTotal]);

  return (
    <>
      <nav
        ref={tabsRef}
        aria-label={t("Ticket lists")}
        className={cn(
          "flex shrink-0 [scrollbar-width:none] overflow-x-auto border-b px-4",
          lists.length > 3 ? "gap-3.5" : "gap-4 xl:gap-6 xl:px-6",
        )}
      >
        {lists.map((name) => {
          const isCurrent = name === list;
          const count = isCurrent ? shownTotal : (counts?.[name] ?? null);

          return (
            <Link
              key={name}
              to="."
              search={{ list: name === "unfinished" ? undefined : name }}
              activeOptions={{ exact: true }}
              data-current={isCurrent || undefined}
              className={cn(
                "flex h-13 shrink-0 items-center gap-1.5 border-b-4 border-transparent pt-1 text-sm font-medium whitespace-nowrap text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring lg:h-14",
                lists.length <= 3 && "xl:gap-2 xl:text-base",
                isCurrent && "border-foreground font-semibold text-foreground",
              )}
            >
              {LIST_LABELS[name].title()}{" "}
              {count === null ? null : (
                <span className="font-bold tabular-nums">{count}</span>
              )}
            </Link>
          );
        })}
      </nav>
      <TicketList
        key={list}
        list={list}
        membershipId={membershipId}
        timeZone={timeZone}
        onTotalChange={setShownTotal}
      />
    </>
  );
}
