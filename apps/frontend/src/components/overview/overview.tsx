import { useEffect, useRef, useState } from "react";
import { LoadFailure } from "@/components/shop/load-failure";
import { RecoveryNotice } from "@/components/shop/recovery-notice";
import { StaleNotice } from "@/components/shop/stale-notice";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { useFocusRecovery } from "@/lib/hooks/use-focus-recovery";
import { useNow } from "@/lib/hooks/use-now";
import { useOverview } from "@/lib/hooks/use-overview";
import type { ShopSession } from "@/lib/services/api/shop/shop.api";
import { elapsedBetween } from "@/lib/utils/moment";
import { formatShopTime } from "@/lib/utils/shop-time";
import { OverviewTickets } from "./overview-tickets";
import { readOverview } from "./read-overview";

type OverviewProps = {
  session: ShopSession;
};

/** What an owner sees who isn't at the shop. Nothing can be changed here. */
export function Overview({
  session: { membershipId, shop, recoveries },
}: OverviewProps) {
  const { query, snapshot, hasFailed, isRefusal } = useOverview(membershipId);
  const now = useNow();
  const [isRefreshing, setIsRefreshing] = useState(false);
  const contentRef = useRef<HTMLElement>(null);
  const focusHandlers = useFocusRecovery(contentRef);

  const reading =
    snapshot &&
    readOverview(snapshot.data, elapsedBetween(snapshot.askedAt, now));

  const isStale = hasFailed || reading?.isOld === true;

  const isOverdueCertain = !isStale && reading?.unverified.total === 0;

  // The route shows two pages, and only knows the title of the other one.
  useEffect(() => {
    document.title = "Overview · Laundy";
  }, []);

  async function refresh() {
    setIsRefreshing(true);
    await query.refetch();
    setIsRefreshing(false);
  }

  return (
    <section
      ref={contentRef}
      aria-labelledby="overview-title"
      tabIndex={-1}
      className="flex flex-col gap-6 rounded-lg outline-none focus-visible:ring-3 focus-visible:ring-ring/30 focus-visible:ring-offset-8"
      {...focusHandlers}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 id="overview-title" className="text-2xl font-medium">
          Overview
        </h1>
        {snapshot ? (
          <div className="flex flex-wrap items-center gap-3">
            <p className="text-sm text-muted-foreground">
              Checked {formatShopTime(snapshot.data.takenAt, shop.timeZone)}
            </p>
            <Button
              variant="outline"
              size="sm"
              focusableWhenDisabled
              disabled={isRefreshing}
              onClick={() => void refresh()}
            >
              {isRefreshing ? "Refreshing…" : "Refresh now"}
            </Button>
          </div>
        ) : null}
      </div>

      {snapshot && isStale ? (
        <StaleNotice
          confirmedAt={Date.parse(snapshot.data.takenAt)}
          timeZone={shop.timeZone}
          isUnreachable={hasFailed}
        />
      ) : null}

      <RecoveryNotice recoveries={recoveries} timeZone={shop.timeZone} />

      {shop.operatingMode === "web" ? null : (
        <Alert role="note">
          <AlertTitle>Work on phones may be missing</AlertTitle>
          <AlertDescription>
            Phones in the shop can work without the internet. What they
            haven&apos;t sent yet isn&apos;t in these lists.
          </AlertDescription>
        </Alert>
      )}

      {hasFailed && !snapshot ? (
        <LoadFailure
          title={isRefusal ? "Couldn't load the lists" : "No data yet"}
          error={query.error ?? query.failureReason}
          isRetrying={query.isFetching}
          onRetry={() => void query.refetch()}
        />
      ) : null}

      {!snapshot && !hasFailed ? (
        <p aria-busy="true">Loading the lists…</p>
      ) : null}

      {reading ? (
        <>
          <OverviewTickets
            title="Overdue"
            list={reading.overdue}
            empty={
              isOverdueCertain
                ? "No overdue tickets"
                : "No overdue tickets at the last check"
            }
            isOverdue
          />
          {reading.unverified.total > 0 ? (
            <OverviewTickets
              title="Not verified"
              description="Their time has passed since the last check. They may have been finished in time."
              list={reading.unverified}
            />
          ) : null}
          <OverviewTickets
            title="Not due yet"
            list={reading.notDue}
            empty="Nothing else is unfinished"
          />
          <OverviewTickets
            title="Awaiting collection"
            list={reading.awaitingCollection}
            empty="No tickets awaiting collection"
          />
        </>
      ) : null}
    </section>
  );
}
