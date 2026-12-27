import type { Promo, TicketLine } from '../../../database/entities';

/** The terms that decide how much a promo takes off. */
export type DiscountTerms = Pick<
  Promo,
  'percent' | 'amountIdr' | 'minimumIdr' | 'services'
>;

type PricedLine = Pick<TicketLine, 'serviceId' | 'amountIdr'>;

const sumUp = (lines: PricedLine[]) =>
  lines.reduce((sum, { amountIdr }) => sum + amountIdr, 0);

/**
 * What a promo takes off an order, or 0 if it doesn't fit. The page shows the
 * same number before anything is saved, so change both. All of this stays far
 * below what a number holds exactly.
 */
export function calculateDiscount(
  { percent, amountIdr, minimumIdr, services }: DiscountTerms,
  lines: PricedLine[],
): number {
  const eligible = sumUp(
    services.length === 0
      ? lines
      : lines.filter((line) =>
          services.some(({ serviceId }) => serviceId === line.serviceId),
        ),
  );

  if (eligible === 0 || eligible < (minimumIdr ?? 0)) {
    return 0;
  }

  const discount =
    percent === null
      ? Math.min(amountIdr ?? 0, eligible)
      : // Adding 50 rounds halves up.
        Math.floor((eligible * percent + 50) / 100);

  // A payment always means that money came in.
  return sumUp(lines) - discount > 0 ? discount : 0;
}
