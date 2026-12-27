import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import { toDays } from "@/components/forms/calendar-days";
import { FiguresPage } from "@/components/shop/figures-page";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { buttonVariants } from "@/components/ui/button";
import { t } from "@/lib/i18n";
import { isRefused } from "@/lib/services/api/api";
import type { DailyPayments } from "@/lib/services/api/payments/payments.api";
import { dailyPaymentsQueryOptions } from "@/lib/services/api/payments/payments.queries";
import type { ShopSession } from "@/lib/services/api/shop/shop.api";
import { cn } from "@/lib/utils/cn";
import { PaymentList } from "./payment-list";
import { PaymentTotals } from "./payment-totals";
import { RefundList } from "./refund-list";

type PaymentsProps = {
  session: ShopSession;
  /** Such as "2026-12-28". Today if it is left out. */
  day: string | undefined;
};

/** What was paid on a day, to compare with the drawer and the bank account. */
export function Payments({ session, day }: PaymentsProps) {
  const { membershipId, shop, context } = session;
  const query = useQuery(dailyPaymentsQueryOptions({ membershipId, day }));

  // A refusal such as 403 replaces what was shown.
  const daily = isRefused(query.error) ? undefined : query.data?.data;

  return (
    <FiguresPage
      title={t("Payments")}
      loadingText={t("Loading the payments…")}
      failedTitle={t("Couldn't load the payments")}
      session={session}
      takenAt={daily?.takenAt}
      query={query}
      nav={<DayLinks shownDay={daily?.day ?? day} today={daily?.today} />}
    >
      {daily ? (
        <Day
          daily={daily}
          timeZone={shop.timeZone}
          isAtShop={context === "shop"}
          membershipId={membershipId}
        />
      ) : null}
    </FiguresPage>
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
