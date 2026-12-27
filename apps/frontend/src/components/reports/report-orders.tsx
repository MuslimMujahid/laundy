import type { ShopReport } from "@/lib/services/api/reports/reports.api";
import { formatQuantity, formatRupiah } from "@/lib/utils/pricing";
import { countOrders, Headline, ReportCard, Row } from "./report-card";
import { describeChange } from "./report-period";

/** What was taken in, by the day of intake. */
export function ReportOrders({ report }: { report: ShopReport }) {
  const { count, valueIdr, previous, cancelled, services, discounts } =
    report.orders;

  return (
    <ReportCard
      title="What customers brought"
      description="Orders taken in on these days, paid or not."
    >
      <Headline value={countOrders(count)}>
        <p>Worth {formatRupiah(valueIdr)}</p>
        <p>{describeChange(valueIdr, previous.valueIdr, report)}</p>
      </Headline>
      {services.length > 0 ? (
        <ul aria-label="By service" className="divide-y border-t">
          {services.map((service) => (
            <Row
              key={`${service.serviceId} ${service.label} ${service.unit}`}
              label={service.label}
              detail={`${formatQuantity(service.quantity, service.unit)} in ${countOrders(service.count)}`}
              value={formatRupiah(service.amountIdr)}
            />
          ))}
        </ul>
      ) : null}
      {discounts.count > 0 ? (
        <ul aria-label="Discounts" className="divide-y border-t">
          {discounts.promos.map(({ promoId, name, ...promo }) => (
            <Row
              key={promoId}
              label={name}
              detail={`Discount on ${countOrders(promo.count)}`}
              value={formatRupiah(-promo.amountIdr)}
            />
          ))}
        </ul>
      ) : null}
      {cancelled.count > 0 ? (
        <p className="text-muted-foreground">
          Not counted: {countOrders(cancelled.count)} cancelled, worth{" "}
          {formatRupiah(cancelled.valueIdr)}
        </p>
      ) : null}
    </ReportCard>
  );
}
