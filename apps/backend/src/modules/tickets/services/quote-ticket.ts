import type { ServiceRate, TicketLine } from '../../../database/entities';
import type { NewTicketLine } from '../../../database/interfaces';
import { badRequest } from './bad-request';

/** The largest value of a PostgreSQL integer column. */
export const MAX_INTEGER = 2_147_483_647;

export type Quote = {
  lines: NewTicketLine[];
  totalIdr: number;
};

type PricedLine = Pick<TicketLine, 'unit' | 'quantity' | 'unitPriceIdr'>;

/** BigInt, because a quantity times a rate can exceed what a number holds exactly. */
function lineAmount({ unit, quantity, unitPriceIdr }: PricedLine): bigint {
  const product = BigInt(quantity) * BigInt(unitPriceIdr);

  // Weight is in hundredths of a kilogram; adding 50 rounds halves up.
  return unit === 'kg' ? (product + 50n) / 100n : product;
}

function toInteger(amount: bigint): number {
  if (amount > MAX_INTEGER) {
    throw badRequest('The ticket amount is too large');
  }

  return Number(amount);
}

/** Works out each amount, then adds the rounded amounts. */
export function priceLines<TLine extends PricedLine>(
  lines: TLine[],
): { lines: (TLine & { amountIdr: number })[]; totalIdr: number } {
  const amounts = lines.map(lineAmount);
  const total = amounts.reduce((sum, amount) => sum + amount, 0n);

  return {
    totalIdr: toInteger(total),
    lines: lines.map((line, index) => ({
      ...line,
      amountIdr: toInteger(amounts[index] ?? 0n),
    })),
  };
}

/** Prices each line with the shop's own rates. */
export function quoteTicket(
  lines: { serviceId: string; quantity: number }[],
  rates: ServiceRate[],
): Quote {
  const ratesByService = new Map(rates.map((rate) => [rate.serviceId, rate]));

  return priceLines(
    lines.map(({ serviceId, quantity }) => {
      const rate = ratesByService.get(serviceId.toLowerCase());

      if (!rate) {
        throw badRequest('A line uses a service without a current rate');
      }

      return {
        serviceId: rate.serviceId,
        rateId: rate.rateId,
        label: rate.label,
        unit: rate.unit,
        quantity,
        unitPriceIdr: rate.amountIdr,
      };
    }),
  );
}
