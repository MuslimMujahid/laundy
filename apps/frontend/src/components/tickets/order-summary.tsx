import { TagHole } from "@/components/brand/tag-hole";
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
    <div className="relative flex flex-col gap-1 rounded-lg bg-tag p-4 lg:tag-shape-top lg:min-h-130 lg:rounded-none lg:px-8 lg:pt-19 lg:pb-8 lg:[--tag-cut:2.25rem]">
      <TagHole className="top-6 left-1/2 hidden -translate-x-1/2 lg:block" />
      <p className="hidden text-2xl font-bold break-words lg:block">
        {customerName.trim() || "No name yet"}
      </p>
      <p className="order-last lg:order-none lg:text-lg">
        {promise === null ? "No promise yet" : `Promised for ${promise}`}
      </p>
      <div className="my-8 hidden border-y border-tag-line py-4 lg:block">
        {lines.length > 0 ? (
          <SummaryLines lines={lines} />
        ) : (
          <p className="flex justify-between">
            No services yet
            <span className="font-semibold">{formatRupiah(0)}</span>
          </p>
        )}
      </div>
      <div className="flex items-center justify-between gap-4 lg:mt-auto lg:block">
        <span className="text-lg font-semibold">Total</span>
        <output className="block text-3xl font-bold tabular-nums lg:text-4xl">
          {formatRupiah(totalIdr)}
        </output>
      </div>
      <p className="mt-8 hidden lg:block">
        The ticket number appears when you save.
      </p>
    </div>
  );
}
