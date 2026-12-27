import { TicketNumber } from "@/components/payments/ticket-number";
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
    return "Taken in today";
  }

  return days === 1 ? "Taken in yesterday" : `Taken in ${days} days ago`;
};

type ReportUnpaidProps = { unpaid: ShopReport["unpaid"]; isAtShop: boolean };

/** What customers still have to pay now, whatever period is shown. */
export function ReportUnpaid({
  unpaid: { total, ready, ages, tickets },
  isAtShop,
}: ReportUnpaidProps) {
  const rows = [
    { label: "Taken in up to 7 days ago", ...ages.upTo7 },
    { label: "8 to 30 days ago", ...ages.upTo30 },
    { label: "Longer ago", ...ages.older },
  ];

  return (
    <ReportCard
      title="Still to be paid"
      description="All unpaid orders as they are now, also from other days."
    >
      <Headline value={formatRupiah(total.valueIdr)}>
        <p>
          {total.count === 0
            ? "Every order is paid"
            : `${countOrders(total.count)}. ${
                ready.count === 0 ? "None" : ready.count
              } of them ready to collect${
                ready.count === 0
                  ? ""
                  : `, worth ${formatRupiah(ready.valueIdr)}`
              }.`}
        </p>
      </Headline>
      {total.count > 0 ? (
        <>
          <ul aria-label="By age" className="divide-y border-t">
            {rows.map(({ label, count, valueIdr }) => (
              <Row
                key={label}
                label={label}
                detail={countOrders(count)}
                value={formatRupiah(valueIdr)}
              />
            ))}
          </ul>
          <MoreDetails label="Show the unpaid orders">
            <Listed shown={tickets.length} total={total.count} order="oldest" />
            <ul aria-label="Unpaid orders" className="divide-y">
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
                      {describeAge(ticket.ageDays)}
                      {ticket.isReady ? ", ready" : null}
                      {ticket.isUnchecked ? ", not checked" : null}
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
