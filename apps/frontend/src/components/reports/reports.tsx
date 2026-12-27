import { useQuery } from "@tanstack/react-query";
import { FiguresPage } from "@/components/shop/figures-page";
import { t } from "@/lib/i18n";
import { isRefused } from "@/lib/services/api/api";
import { reportQueryOptions } from "@/lib/services/api/reports/reports.queries";
import type { ShopSession } from "@/lib/services/api/shop/shop.api";
import { MoneyChart } from "./money-chart";
import { PeriodNav } from "./period-nav";
import { ReportDeliveries } from "./report-deliveries";
import { ReportMoney } from "./report-money";
import { ReportNotes } from "./report-notes";
import { ReportOrders } from "./report-orders";
import { toRange, type ReportSearch } from "./report-period";
import { ReportPromises } from "./report-promises";
import { ReportUnpaid } from "./report-unpaid";

type ReportsProps = { session: ShopSession; search: ReportSearch };

/** How the shop did in a period: five questions of its owner. */
export function Reports({ session, search }: ReportsProps) {
  const { membershipId, shop, context } = session;
  const query = useQuery(reportQueryOptions({ membershipId, ...search }));

  // A refusal such as 403 replaces what was shown.
  const report = isRefused(query.error) ? undefined : query.data?.data;
  const isAtShop = context === "shop";

  return (
    <FiguresPage
      title={t("Reports")}
      loadingText={t("Loading the report…")}
      failedTitle={t("Couldn't load the report")}
      session={session}
      takenAt={report?.takenAt}
      query={query}
      nav={
        <PeriodNav
          period={search.period ?? "month"}
          range={
            report ? { from: report.from, to: report.to } : toRange(search)
          }
          today={report?.today}
        />
      }
    >
      {report ? (
        <div className="grid items-start gap-4 lg:grid-cols-2 lg:gap-5">
          <ReportMoney report={report} />
          {/* One day would be one bar. */}
          {report.from === report.to ? null : <MoneyChart report={report} />}
          <ReportOrders report={report} />
          <ReportUnpaid unpaid={report.unpaid} isAtShop={isAtShop} />
          <ReportPromises
            promises={report.promises}
            timeZone={shop.timeZone}
            isAtShop={isAtShop}
          />
          <ReportDeliveries
            deliveries={report.deliveries}
            timeZone={shop.timeZone}
            isAtShop={isAtShop}
            isOffered={shop.offersDelivery}
          />
          <ReportNotes
            notes={report.notes}
            timeZone={shop.timeZone}
            isAtShop={isAtShop}
          />
        </div>
      ) : null}
    </FiguresPage>
  );
}
