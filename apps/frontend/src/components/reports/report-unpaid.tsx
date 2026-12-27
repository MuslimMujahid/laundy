import { TicketNumber } from "@/components/payments/ticket-number";
import { t } from "@/lib/i18n";
import type { ShopReport } from "@/lib/services/api/reports/reports.api";
import { formatRupiah } from "@/lib/utils/pricing";
import {
  countOrders,
  Headline,
  Listed,
  MoreDetails,
  ReportCard,
  Row,
} from "./report-card";

const describeAge = (days: number) => {
  if (days === 0) {
    return t("Taken in today");
  }

  return days === 1
    ? t("Taken in yesterday")
    : t("Taken in {days} days ago", { days });
};

type ReportUnpaidProps = { unpaid: ShopReport["unpaid"]; isAtShop: boolean };

/** What customers still have to pay now, whatever period is shown. */
export function ReportUnpaid({
  unpaid: { total, ready, ages, tickets },
  isAtShop,
}: ReportUnpaidProps) {
  const rows = [
    { label: t("Taken in up to 7 days ago"), ...ages.upTo7 },
    { label: t("8 to 30 days ago"), ...ages.upTo30 },
    { label: t("Longer ago"), ...ages.older },
  ];

  return (
    <ReportCard
      title={t("Still to be paid")}
      description={t(
        "All unpaid orders as they are now, also from other days.",
      )}
    >
      <Headline value={formatRupiah(total.valueIdr)}>
        <p>
          {total.count === 0
            ? t("Every order is paid")
            : ready.count === 0
              ? t("{orders}. None of them ready to collect.", {
                  orders: countOrders(total.count),
                })
              : t(
                  "{orders}. {count} of them ready to collect, worth {amount}.",
                  {
                    orders: countOrders(total.count),
                    count: ready.count,
                    amount: formatRupiah(ready.valueIdr),
                  },
                )}
        </p>
      </Headline>
      {total.count > 0 ? (
        <>
          <ul aria-label={t("By age")} className="divide-y border-t">
            {rows.map(({ label, count, valueIdr }) => (
              <Row
                key={label}
                label={label}
                detail={countOrders(count)}
                value={formatRupiah(valueIdr)}
              />
            ))}
          </ul>
          <MoreDetails label={t("Show the unpaid orders")}>
            <Listed shown={tickets.length} total={total.count} order="oldest" />
            <ul aria-label={t("Unpaid orders")} className="divide-y">
              {tickets.map((ticket) => (
                <li
                  key={ticket.reference}
                  className="flex items-baseline justify-between gap-4 py-2.5"
                >
                  <span className="min-w-0">
                    <TicketNumber
                      reference={ticket.reference}
                      isLink={isAtShop}
                    />{" "}
                    <span className="text-muted-foreground">
                      {[
                        describeAge(ticket.ageDays),
                        ...(ticket.isReady ? [t("ready")] : []),
                        ...(ticket.isUnchecked ? [t("not checked")] : []),
                      ].join(", ")}
                    </span>
                  </span>{" "}
                  <span className="shrink-0 font-semibold tabular-nums">
                    {formatRupiah(ticket.totalIdr)}
                  </span>
                </li>
              ))}
            </ul>
          </MoreDetails>
        </>
      ) : null}
    </ReportCard>
  );
}
