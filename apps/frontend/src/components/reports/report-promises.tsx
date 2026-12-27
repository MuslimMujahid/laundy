import { TicketNumber } from "@/components/payments/ticket-number";
import { t } from "@/lib/i18n";
import type { ShopReport } from "@/lib/services/api/reports/reports.api";
import { describeLateness, formatShopTime } from "@/lib/utils/shop-time";
import {
  countOrders,
  Headline,
  Listed,
  MoreDetails,
  ReportCard,
  Row,
} from "./report-card";

const MINUTE_MS = 60_000;

type ReportPromisesProps = {
  promises: ShopReport["promises"];
  timeZone: string;
  isAtShop: boolean;
};

/** Whether laundry was ready when the shop said it would be. */
export function ReportPromises({
  promises: { inTime, late, open, unknown, changed, averageLateMs, tickets },
  timeZone,
  isAtShop,
}: ReportPromisesProps) {
  const due = inTime + late;

  return (
    <ReportCard
      title={t("Ready when promised")}
      description={t("Orders promised for these days.")}
    >
      <Headline
        value={
          due === 0
            ? t("None due yet")
            : t("{count} of {total}", { count: inTime, total: due })
        }
      >
        {averageLateMs === null ? null : (
          <p>
            {averageLateMs < MINUTE_MS
              ? t("The late ones took less than a minute longer")
              : t("On average: {lateness}", {
                  lateness: describeLateness(averageLateMs),
                })}
          </p>
        )}
        {changed > 0 ? (
          <p>
            {t(
              "The promised time was moved for {orders}, and the new one counts",
              {
                orders: countOrders(changed),
              },
            )}
          </p>
        ) : null}
      </Headline>
      <ul aria-label={t("Promises")} className="divide-y border-t">
        <Row label={t("Ready in time")} value={String(inTime)} />
        <Row label={t("Late")} value={String(late)} />
        {open > 0 ? (
          <Row label={t("Not due yet")} value={String(open)} />
        ) : null}
        {unknown > 0 ? (
          <Row
            label={t("Not known")}
            detail={t("The records about it were lost")}
            value={String(unknown)}
          />
        ) : null}
      </ul>
      {late > 0 ? (
        <MoreDetails label={t("Show the late orders")}>
          <Listed shown={tickets.length} total={late} order="latest" />
          <ul aria-label={t("Late orders")} className="divide-y">
            {tickets.map(({ reference, promisedAt, readyAt }) => (
              <li key={reference} className="py-2.5">
                <p>
                  <TicketNumber reference={reference} isLink={isAtShop} />{" "}
                  <span className="font-semibold">
                    {readyAt === null
                      ? t("Still not ready")
                      : describeLateness(
                          Date.parse(readyAt) - Date.parse(promisedAt),
                        )}
                  </span>
                </p>{" "}
                <p className="mx-2 text-sm text-muted-foreground">
                  {t("Promised for {time}", {
                    time: formatShopTime(promisedAt, timeZone),
                  })}
                </p>
              </li>
            ))}
          </ul>
        </MoreDetails>
      ) : null}
    </ReportCard>
  );
}
