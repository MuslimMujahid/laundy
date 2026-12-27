import { getLanguage, t } from "@/lib/i18n";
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
      ? t("Enter the services first")
      : t("None on this order");
  }

  const { minimumIdr } = promo;

  if (minimumIdr !== null && eligible < minimumIdr) {
    return t("{missing} short of {minimum}", {
      missing: formatRupiah(minimumIdr - eligible),
      minimum: formatRupiah(minimumIdr),
    });
  }

  return t("The order costs too little for it");
}

function listServices({ services }: Pick<Promo, "services">): string | null {
  return services.length === 0
    ? null
    : new Intl.ListFormat(getLanguage() === "id" ? "id-ID" : "en-GB", {
        type: "conjunction",
      }).format(services.map(({ label }) => label));
}

/** What it takes off, such as "10% off Cuci Setrika, from Rp50,000". */
export function describeTerms(promo: Promo): string {
  const amount =
    promo.percent === null
      ? formatRupiah(promo.amountIdr ?? 0)
      : `${promo.percent}%`;

  const services = listServices(promo);

  return [
    services
      ? t("{amount} off {services}", { amount, services })
      : t("{amount} off the whole order", { amount }),
    promo.minimumIdr !== null &&
      t("from {amount}", { amount: formatRupiah(promo.minimumIdr) }),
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
      ? t("Only on {day}", { day: day(firstDay) })
      : describeRange({ from: firstDay, to: lastDay }, { withYear: true });
  }

  if (firstDay) {
    return t("From {day}", { day: day(firstDay) });
  }

  return lastDay
    ? t("Until {day}", { day: day(lastDay) })
    : t("Every day, until you end it");
}
