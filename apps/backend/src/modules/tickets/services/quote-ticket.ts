import type {
  DeliveryFee,
  Promo,
  ServiceRate,
  TicketLine,
} from '../../../database/entities';
import type { NewTicketLine } from '../../../database/interfaces';
import { badRequest } from '../../../shared/errors';
import { MAX_INTEGER } from '../../../shared/validation';
import { calculateDiscount } from './discount';

export type Quote = {
  lines: NewTicketLine[];
  promoId: string | null;
  discountIdr: number;
  deliveryFeeId: string | null;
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

/** A promo never lowers the fee, so it's added last. */
export const withFee = (amountIdr: number, fee: DeliveryFee | null): number =>
  toInteger(BigInt(amountIdr) + BigInt(fee?.amountIdr ?? 0));

/**
 * Prices each line with the shop's own rates, takes off the promo, then adds the
 * delivery. Refuses a promo that doesn't fit, so nobody promises a discount that
 * isn't there.
 */
export function quoteTicket(
  lines: { serviceId: string; quantity: number }[],
  rates: ServiceRate[],
  promo: Promo | null = null,
  fee: DeliveryFee | null = null,
): Quote {
  const ratesByService = new Map(rates.map((rate) => [rate.serviceId, rate]));

  const priced = priceLines(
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

  const discountIdr = promo ? calculateDiscount(promo, priced.lines) : 0;

  if (promo && discountIdr === 0) {
    throw badRequest("This promo doesn't fit the order");
  }

  return {
    lines: priced.lines,
    promoId: promo?.id ?? null,
    discountIdr,
    deliveryFeeId: fee?.id ?? null,
    totalIdr: withFee(priced.totalIdr - discountIdr, fee),
  };
}
