import { TicketNumber } from "@/components/payments/ticket-number";
import { t } from "@/lib/i18n";
import type { ShopReport } from "@/lib/services/api/reports/reports.api";
import { describeLateness, formatShopTime } from "@/lib/utils/shop-time";
import { Headline, Listed, MoreDetails, ReportCard, Row } from "./report-card";

type ReportDeliveriesProps = {
  deliveries: ShopReport["deliveries"];
  timeZone: string;
  isAtShop: boolean;
  /** Whether orders of this shop can be brought to the customer now. */
  isOffered: boolean;
};

/** Whether customers got their laundry when the shop said they would. */
export function ReportDeliveries({
  deliveries: { inTime, late, open, unknown, tickets },
  timeZone,
  isAtShop,
  isOffered,
}: ReportDeliveriesProps) {
  const due = inTime + late;

  if (!isOffered && due + open + unknown === 0) {
    return null;
  }

  return (
    <ReportCard
      title={t("Delivered when planned")}
      description={t("Home deliveries planned for these days.")}
    >
      <Headline
        value={
          due === 0
            ? t("None due yet")
            : t("{count} of {total}", { count: inTime, total: due })
        }
      />
      <ul aria-label={t("Deliveries")} className="divide-y border-t">
        <Row label={t("Delivered in time")} value={String(inTime)} />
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
        <MoreDetails label={t("Show the late deliveries")}>
          <Listed shown={tickets.length} total={late} order="latest" />
          <ul aria-label={t("Late deliveries")} className="divide-y">
            {tickets.map(({ reference, deliverAt, deliveredAt }) => (
              <li key={reference} className="py-2.5">
                <p>
                  <TicketNumber reference={reference} isLink={isAtShop} />{" "}
                  <span className="font-semibold">
                    {deliveredAt === null
                      ? t("Still not delivered")
                      : describeLateness(
                          Date.parse(deliveredAt) - Date.parse(deliverAt),
                        )}
                  </span>
                </p>{" "}
                <p className="mx-2 text-sm text-muted-foreground">
                  {t("Planned for {time}", {
                    time: formatShopTime(deliverAt, timeZone),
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
