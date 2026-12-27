import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import { useRef } from "react";
import { Loading } from "@/components/brand/loading";
import { toDays } from "@/components/forms/calendar-days";
import { LoadFailure } from "@/components/shop/load-failure";
import { Page } from "@/components/shop/page";
import { RecoveryNotice } from "@/components/shop/recovery-notice";
import { StaleNotice } from "@/components/shop/stale-notice";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { buttonVariants } from "@/components/ui/button";
import { useFocusRecovery } from "@/lib/hooks/use-focus-recovery";
import { useIsOnline } from "@/lib/hooks/use-is-online";
import { t } from "@/lib/i18n";
import { isRefused } from "@/lib/services/api/api";
import type { DailyPayments } from "@/lib/services/api/payments/payments.api";
import { dailyPaymentsQueryOptions } from "@/lib/services/api/payments/payments.queries";
import type { ShopSession } from "@/lib/services/api/shop/shop.api";
import { cn } from "@/lib/utils/cn";
import { formatShopTime } from "@/lib/utils/shop-time";
import { PaymentList } from "./payment-list";
import { PaymentTotals } from "./payment-totals";
import { RefundList } from "./refund-list";

type PaymentsProps = {
  session: ShopSession;
  /** Such as "2026-12-28". Today if it is left out. */
  day: string | undefined;
};

/** What was paid on a day, to compare with the drawer and the bank account. */
export function Payments({
  session: { membershipId, shop, recoveries, context },
  day,
}: PaymentsProps) {
  const query = useQuery(dailyPaymentsQueryOptions({ membershipId, day }));
  const isOnline = useIsOnline();
  const contentRef = useRef<HTMLElement>(null);
  const focusHandlers = useFocusRecovery(contentRef);
  const { timeZone } = shop;

  // A refusal such as 403 replaces what was shown.
  const daily = isRefused(query.error) ? undefined : query.data?.data;

  return (
    <section
      ref={contentRef}
      aria-labelledby="payments-title"
      tabIndex={-1}
      className="focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
      {...focusHandlers}
    >
      <Page className="max-w-360 gap-4 lg:gap-6 lg:py-9">
        <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-1">
          <h1 id="payments-title" className="text-2xl font-bold lg:text-3xl">
            {t("Payments")}
          </h1>
          {daily ? (
            <p className="text-muted-foreground">
              {t("Checked {time}", {
                time: formatShopTime(daily.takenAt, timeZone),
              })}
            </p>
          ) : null}
        </div>

        <DayLinks shownDay={daily?.day ?? day} today={daily?.today} />

        {daily && (!isOnline || query.isError) ? (
          <StaleNotice
            confirmedAt={Date.parse(daily.takenAt)}
            timeZone={timeZone}
          />
        ) : null}

        <RecoveryNotice recoveries={recoveries} timeZone={timeZone} />

        {shop.operatingMode === "web" ? null : (
          <Alert role="note">
            <AlertTitle>{t("Payments on phones may be missing")}</AlertTitle>
            <AlertDescription>
              {t(
                "Phones in the shop can work without the internet. What they haven't sent yet isn't in these totals.",
              )}
            </AlertDescription>
          </Alert>
        )}

        {daily ? (
          <Day
            daily={daily}
            timeZone={timeZone}
            isAtShop={context === "shop"}
            membershipId={membershipId}
          />
        ) : null}

        {!daily && (query.isError || !isOnline) ? (
          <LoadFailure
            title={t("Couldn't load the payments")}
            error={query.error}
            isRetrying={query.isFetching}
            onRetry={() => void query.refetch()}
          />
        ) : null}

        {!daily && !query.isError && isOnline ? (
          <Loading>{t("Loading the payments…")}</Loading>
        ) : null}
      </Page>
    </section>
  );
}

type DayLinksProps = {
  /** Unknown while today is still loading. */
  shownDay: string | undefined;
  /** At the shop, by the server's clock. */
  today: string | undefined;
};

/** One day back or forward. There is nothing to see after today. */
function DayLinks({ shownDay, today }: DayLinksProps) {
  const [previous, shown, next] = shownDay ? toDays(shownDay, 3, -1) : [];
  const linkClass = cn(buttonVariants({ variant: "outline" }), "px-3");

  return (
    <nav
      aria-label={t("Day")}
      className="flex min-h-11 flex-wrap items-center gap-3"
    >
      <div className="flex max-w-full items-center gap-3">
        {previous ? (
          <Link
            to="/payments"
            search={{ day: previous.date }}
            aria-label={t("Previous day")}
            className={linkClass}
          >
            <ChevronLeftIcon aria-hidden="true" />
          </Link>
        ) : null}
        {shown ? (
          <p aria-live="polite" className="min-w-0 text-lg font-bold">
            {shown.date === today ? `${t("Today")}, ` : null}
            {shown.name}
          </p>
        ) : null}
        {/* Days are text such as "2026-12-28", which also sorts as a day. */}
        {next && today && next.date <= today ? (
          <Link
            to="/payments"
            search={{ day: next.date === today ? undefined : next.date }}
            aria-label={t("Next day")}
            className={linkClass}
          >
            <ChevronRightIcon aria-hidden="true" />
          </Link>
        ) : null}
      </div>
      {next && today && next.date !== today && shown?.date !== today ? (
        <Link
          to="/payments"
          search={{}}
          className={cn(buttonVariants({ variant: "outline" }))}
        >
          {t("Today")}
        </Link>
      ) : null}
    </nav>
  );
}

type DayProps = {
  daily: DailyPayments;
  timeZone: string;
  isAtShop: boolean;
  membershipId: string;
};

function Day({
  daily: { payments, refunds, ...totals },
  timeZone,
  isAtShop,
  membershipId,
}: DayProps) {
  return (
    <>
      <PaymentTotals {...totals} />
      {payments.some(({ isFromCheck }) => isFromCheck) ? (
        <Alert role="note">
          <AlertTitle>{t("Some of this may be from another day")}</AlertTitle>
          <AlertDescription>
            {t(
              "An owner found out about these payments while checking orders after a backup. They count on the day of the check, but the money may have come in earlier.",
            )}
          </AlertDescription>
        </Alert>
      ) : null}
      {refunds.length > 0 ? (
        <RefundList refunds={refunds} timeZone={timeZone} isAtShop={isAtShop} />
      ) : null}
      {payments.length > 0 ? (
        <PaymentList
          payments={payments}
          timeZone={timeZone}
          isAtShop={isAtShop}
          membershipId={membershipId}
        />
      ) : null}
    </>
  );
}
