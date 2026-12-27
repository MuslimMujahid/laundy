import { countPayments, MoneyCard } from "@/components/payments/money-card";
import { t } from "@/lib/i18n";
import type { ShopReport } from "@/lib/services/api/reports/reports.api";
import { describeChange } from "./report-period";

/** What came in, by the day it was paid. */
export function ReportMoney({ report }: { report: ShopReport }) {
  const { received, refunded, previous, methods } = report.money;

  return (
    <MoneyCard
      title={t("Money received")}
      total={received}
      refundTotal={refunded}
      methods={methods.map(({ method, received: total }) => ({
        method,
        ...total,
      }))}
      refundMethods={methods.map(({ method, refunded: total }) => ({
        method,
        ...total,
      }))}
    >
      <p className="mt-1 text-on-primary-soft">
        {received.count === 0
          ? t("No payments")
          : countPayments(received.count)}
        .{" "}
        {describeChange(
          received.amountIdr,
          previous.received.amountIdr,
          report,
        )}
        .
      </p>
    </MoneyCard>
  );
}
