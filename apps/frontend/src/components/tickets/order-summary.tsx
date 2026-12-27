import { SoapBubbles } from "@/components/brand/soap-bubbles";
import { t } from "@/lib/i18n";
import type { ServiceUnit } from "@/lib/services/api/shop/shop.api";
import { formatQuantity, formatRupiah } from "@/lib/utils/pricing";

export type SummaryLine = {
  id: string;
  label: string;
  quantity: number;
  unit: ServiceUnit;
  amountIdr: number;
};

/** What is ordered and what it costs, line by line. */
export function SummaryLines({ lines }: { lines: SummaryLine[] }) {
  return (
    <ul className="flex flex-col gap-3 lg:gap-4">
      {lines.map(({ id, label, quantity, unit, amountIdr }) => (
        <li key={id} className="flex items-baseline justify-between gap-4">
          <span className="min-w-0 break-words">
            {label}, {formatQuantity(quantity, unit)}
          </span>
          <span className="font-semibold tabular-nums">
            {formatRupiah(amountIdr)}
          </span>
        </li>
      ))}
    </ul>
  );
}

type OrderSummaryProps = {
  customerName: string;
  /** Such as "tomorrow, 17:00", or null while there is none. */
  promise: string | null;
  lines: SummaryLine[];
  totalIdr: number;
};

/**
 * The order so far, as it will be on the bag tag. In a narrow window only the
 * promise and the total, because the form is right above it.
 */
export function OrderSummary({
  customerName,
  promise,
  lines,
  totalIdr,
}: OrderSummaryProps) {
  return (
    <div className="soap-bar flex flex-col gap-1 px-7 py-6 lg:px-9 lg:py-9">
      <SoapBubbles />
      <p className="hidden text-2xl font-bold break-words lg:block">
        {customerName.trim() || t("No name yet")}
      </p>
      <p className="order-last lg:order-none lg:text-lg">
        {promise === null
          ? t("No promise yet")
          : t("Promised for {time}", { time: promise })}
      </p>
      <div className="my-6 hidden border-y border-tag-line py-4 lg:block">
        {lines.length > 0 ? (
          <SummaryLines lines={lines} />
        ) : (
          <p className="flex justify-between">
            {t("No services yet")}{" "}
            <span className="font-semibold">{formatRupiah(0)}</span>
          </p>
        )}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-x-4 lg:block">
        <span className="text-lg font-semibold">{t("Total")}</span>
        <output className="block text-3xl font-bold tabular-nums lg:text-4xl">
          {formatRupiah(totalIdr)}
        </output>
      </div>
    </div>
  );
}
