import { describeRange } from "@/lib/utils/day-range";
import type { Promo } from "@/lib/services/api/promos/promos.api";
import { formatRupiah } from "./pricing";

type PricedLine = { serviceId: string; amountIdr: number };

const sumUp = (lines: PricedLine[]) =>
  lines.reduce((sum, { amountIdr }) => sum + amountIdr, 0);

/** The lines that a promo applies to, added up. */
function sumEligible(
  { services }: Pick<Promo, "services">,
  lines: PricedLine[],
) {
  return sumUp(
    services.length === 0
      ? lines
      : lines.filter((line) =>
          services.some(({ serviceId }) => serviceId === line.serviceId),
        ),
  );
}

/**
 * A preview of the discount, or 0 if the promo doesn't fit the order. The
 * backend calculates the one it saves, in the same way.
 */
export function previewDiscount(promo: Promo, lines: PricedLine[]): number {
  const eligible = sumEligible(promo, lines);

  if (eligible === 0 || eligible < (promo.minimumIdr ?? 0)) {
    return 0;
  }

  const discount =
    promo.percent === null
      ? Math.min(promo.amountIdr ?? 0, eligible)
      : Math.floor((eligible * promo.percent + 50) / 100);

  return sumUp(lines) - discount > 0 ? discount : 0;
}

/** Why a promo takes nothing off this order, or null if it does. */
export function whyNoDiscount(
  promo: Promo,
  lines: PricedLine[],
): string | null {
  if (previewDiscount(promo, lines) > 0) {
    return null;
  }

  const eligible = sumEligible(promo, lines);

  if (eligible === 0) {
    return lines.length === 0
      ? "Enter the services first"
      : "None on this order";
  }

  const { minimumIdr } = promo;

  if (minimumIdr !== null && eligible < minimumIdr) {
    return `${formatRupiah(minimumIdr - eligible)} short of ${formatRupiah(minimumIdr)}`;
  }

  return "The order costs too little for it";
}

function listServices({ services }: Pick<Promo, "services">): string | null {
  return services.length === 0
    ? null
    : new Intl.ListFormat("en-GB", { type: "conjunction" }).format(
        services.map(({ label }) => label),
      );
}

/** What it takes off, such as "10% off Cuci Setrika, from Rp50,000". */
export function describeTerms(promo: Promo): string {
  const amount =
    promo.percent === null
      ? formatRupiah(promo.amountIdr ?? 0)
      : `${promo.percent}%`;

  const services = listServices(promo);

  return [
    `${amount} off ${services ?? "the whole order"}`,
    promo.minimumIdr !== null && `from ${formatRupiah(promo.minimumIdr)}`,
  ]
    .filter(Boolean)
    .join(", ");
}

/** On which days it can be given. */
export function describePromoDays({
  firstDay,
  lastDay,
}: Pick<Promo, "firstDay" | "lastDay">): string {
  const day = (date: string) =>
    describeRange({ from: date, to: date }, { withYear: true });

  if (firstDay && lastDay) {
    return firstDay === lastDay
      ? `Only on ${day(firstDay)}`
      : describeRange({ from: firstDay, to: lastDay }, { withYear: true });
  }

  if (firstDay) {
    return `From ${day(firstDay)}`;
  }

  return lastDay ? `Until ${day(lastDay)}` : "Every day, until you end it";
}
