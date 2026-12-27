import { useRouterState } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { Loading } from "@/components/brand/loading";
import { LoadFailure } from "@/components/shop/load-failure";
import { Page } from "@/components/shop/page";
import { RecoveryNotice } from "@/components/shop/recovery-notice";
import { StaleNotice } from "@/components/shop/stale-notice";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { useFocusRecovery } from "@/lib/hooks/use-focus-recovery";
import { useNow } from "@/lib/hooks/use-now";
import { useOverview } from "@/lib/hooks/use-overview";
import { t } from "@/lib/i18n";
import type { OverviewTicket } from "@/lib/services/api/overview/overview.api";
import type { ShopSession } from "@/lib/services/api/shop/shop.api";
import { elapsedBetween } from "@/lib/utils/moment";
import { cn } from "@/lib/utils/cn";
import {
  describeLateness,
  describeDayAndTime,
  formatShopTime,
} from "@/lib/utils/shop-time";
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

  // Orders that already have a delivery keep it after the shop stops.
  const hasDeliveries =
    shop.offersDelivery || (reading?.deliveries.total ?? 0) > 0;

  const groupCount =
    3 +
    (hasDeliveries ? 1 : 0) +
    ((reading?.unverified.total ?? 0) > 0 ? 1 : 0);

  const isOverdueCertain = !isStale && reading?.unverified.total === 0;

  // The route shows two pages, and only knows the title of the other one.
  const title = `${t("Overview")} · Laundy`;

  const routeTitle = useRouterState({
    select: ({ matches }) =>
      matches.at(-1)?.meta?.find((tag) => tag && "title" in tag)?.title,
  });

  useEffect(() => {
    document.title = title;
  }, [title, routeTitle]);

  async function refresh() {
    setIsRefreshing(true);
    await query.refetch();
    setIsRefreshing(false);
  }

  const { timeZone } = shop;

  // The server's clock, because this device's may be wrong. Infinite once
  // that can't tell any more how long ago the server looked.
  const serverNow = snapshot
    ? Date.parse(snapshot.data.takenAt) + elapsedBetween(snapshot.askedAt, now)
    : 0;

  const describeTime = (instant: string) =>
    Number.isFinite(serverNow)
      ? describeDayAndTime(instant, timeZone, serverNow)
      : formatShopTime(instant, timeZone);

  const describeDue = ({ promisedAt }: OverviewTicket) =>
    t("Due {time}", { time: describeTime(promisedAt) });

  const refreshButton = (
    <Button
      variant="outline"
      className="order-last sm:order-none"
      focusableWhenDisabled
      disabled={isRefreshing}
      onClick={() => void refresh()}
    >
      {isRefreshing ? t("Refreshing…") : t("Refresh now")}
    </Button>
  );

  return (
    <section
      ref={contentRef}
      aria-labelledby="overview-title"
      tabIndex={-1}
      className="focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
      {...focusHandlers}
    >
      <Page className="max-w-360 gap-4 lg:gap-6 lg:py-9">
        {/* On a phone, its button goes to the end of the page. */}
        <div className="contents sm:flex sm:flex-wrap sm:items-center sm:gap-x-5 sm:gap-y-2">
          <div className="flex flex-1 flex-wrap items-center justify-between gap-x-5 gap-y-1">
            <h1 id="overview-title" className="text-2xl font-bold lg:text-3xl">
              {t("Overview")}
            </h1>
            {snapshot ? (
              <p className="basis-full text-muted-foreground sm:basis-auto">
                {t("Checked {time}", {
                  time: formatShopTime(snapshot.data.takenAt, timeZone),
                })}
              </p>
            ) : null}
          </div>
          {snapshot ? refreshButton : null}
        </div>

        {snapshot && isStale ? (
          <StaleNotice
            confirmedAt={Date.parse(snapshot.data.takenAt)}
            timeZone={timeZone}
            isUnreachable={hasFailed}
          />
        ) : null}

        <RecoveryNotice recoveries={recoveries} timeZone={timeZone} />

        {shop.operatingMode === "web" ? null : (
          <Alert role="note">
            <AlertTitle>{t("Work on phones may be missing")}</AlertTitle>
            <AlertDescription>
              {t(
                "Phones in the shop can work without the internet. What they haven't sent yet isn't in these lists.",
              )}
            </AlertDescription>
          </Alert>
        )}

        {hasFailed && !snapshot ? (
          <LoadFailure
            title={isRefusal ? t("Couldn't load the lists") : t("No data yet")}
            error={query.error ?? query.failureReason}
            isRetrying={query.isFetching}
            onRetry={() => void query.refetch()}
          />
        ) : null}

        {!snapshot && !hasFailed ? (
          <Loading>{t("Loading the lists…")}</Loading>
        ) : null}

        {reading ? (
          <div
            className={cn(
              "grid items-start gap-4 lg:gap-5",
              groupCount === 3 && "lg:grid-cols-3",
              groupCount === 4 && "sm:grid-cols-2 xl:grid-cols-4",
              groupCount === 5 && "sm:grid-cols-2 xl:grid-cols-3",
            )}
          >
            <OverviewTickets
              title={t("Overdue")}
              list={reading.overdue}
              empty={
                isOverdueCertain
                  ? t("No overdue tickets")
                  : t("No overdue tickets at the last check")
              }
              isUrgent
              now={serverNow}
              // It may have been finished since then.
              describeTime={({ promisedAt }) =>
                isStale
                  ? t("Late at the last check")
                  : describeLateness(serverNow - Date.parse(promisedAt))
              }
            />
            {reading.unverified.total > 0 ? (
              <OverviewTickets
                title={t("Not verified")}
                description={t(
                  "Their time has passed since the last check. They may have been finished in time.",
                )}
                list={reading.unverified}
                now={serverNow}
                describeTime={describeDue}
              />
            ) : null}
            <OverviewTickets
              title={t("Not due yet")}
              list={reading.notDue}
              empty={t("Nothing else is unfinished")}
              now={serverNow}
              describeTime={describeDue}
            />
            <OverviewTickets
              title={t("Awaiting collection")}
              list={reading.awaitingCollection}
              empty={t("No tickets awaiting collection")}
              now={serverNow}
              describeTime={({ readyAt }) =>
                readyAt && t("Since {time}", { time: describeTime(readyAt) })
              }
            />
            {hasDeliveries ? (
              <OverviewTickets
                title={t("Deliveries")}
                list={reading.deliveries}
                empty={t("Nothing is ready to be brought to a customer")}
                now={serverNow}
                describeTime={({ deliverAt, isLateForDelivery }) => {
                  if (deliverAt === null) {
                    return null;
                  }

                  if (!isLateForDelivery) {
                    return t("Planned for {time}", {
                      time: describeTime(deliverAt),
                    });
                  }

                  return isStale
                    ? t("Late at the last check")
                    : describeLateness(serverNow - Date.parse(deliverAt));
                }}
              />
            ) : null}
          </div>
        ) : null}
      </Page>
    </section>
  );
}
