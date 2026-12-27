import { t } from "@/lib/i18n";
import type { ShopReport } from "@/lib/services/api/reports/reports.api";
import { formatQuantity, formatRupiah } from "@/lib/utils/pricing";
import { countOrders, Headline, ReportCard, Row } from "./report-card";
import { describeChange } from "./report-period";

/** What was taken in, by the day of intake. */
export function ReportOrders({ report }: { report: ShopReport }) {
  const { count, valueIdr, previous, cancelled, services, discounts, fees } =
    report.orders;

  return (
    <ReportCard
      title={t("What customers brought")}
      description={t("Orders taken in on these days, paid or not.")}
    >
      <Headline value={countOrders(count)}>
        <p>{t("Worth {amount}", { amount: formatRupiah(valueIdr) })}</p>
        <p>{describeChange(valueIdr, previous.valueIdr, report)}</p>
      </Headline>
      {services.length > 0 ? (
        <ul aria-label={t("By service")} className="divide-y border-t">
          {services.map((service) => (
            <Row
              key={`${service.serviceId} ${service.label} ${service.unit}`}
              label={service.label}
              detail={t("{quantity} in {orders}", {
                quantity: formatQuantity(service.quantity, service.unit),
                orders: countOrders(service.count),
              })}
              value={formatRupiah(service.amountIdr)}
            />
          ))}
        </ul>
      ) : null}
      {discounts.count > 0 ? (
        <ul aria-label={t("Discounts")} className="divide-y border-t">
          {discounts.promos.map(({ promoId, name, ...promo }) => (
            <Row
              key={promoId}
              label={name}
              detail={t("Discount on {orders}", {
                orders: countOrders(promo.count),
              })}
              value={formatRupiah(-promo.amountIdr)}
            />
          ))}
        </ul>
      ) : null}
      {fees.count > 0 ? (
        <ul
          aria-label={t("Pickup and delivery fees")}
          className="divide-y border-t"
        >
          {fees.names.map(({ name, count, amountIdr }) => (
            <Row
              key={name}
              label={name}
              detail={t("Fee on {orders}", {
                orders: countOrders(count),
              })}
              value={formatRupiah(amountIdr)}
            />
          ))}
        </ul>
      ) : null}
      {cancelled.count > 0 ? (
        <p className="text-muted-foreground">
          {t("Not counted: {orders} cancelled, worth {amount}", {
            orders: countOrders(cancelled.count),
            amount: formatRupiah(cancelled.valueIdr),
          })}
        </p>
      ) : null}
    </ReportCard>
  );
}
