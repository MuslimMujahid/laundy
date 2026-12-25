import { HttpStatus } from '@nestjs/common';
import type { ServiceRate, TicketLine } from '../../../database/entities';
import { ApiException, ErrorCodes } from '../../../shared/errors';

/** The largest value of a PostgreSQL integer column. */
export const MAX_INTEGER = 2_147_483_647;

export type QuotedLine = Omit<TicketLine, 'id'> & { rateId: string };

export type Quote = {
  lines: QuotedLine[];
  totalIdr: number;
};

function badRequest(message: string): ApiException {
  return new ApiException({
    code: ErrorCodes.BAD_REQUEST,
    message,
    status: HttpStatus.BAD_REQUEST,
  });
}

/** BigInt, because a quantity times a rate can exceed what a number holds exactly. */
function lineAmount(quantity: number, rate: ServiceRate): bigint {
  const product = BigInt(quantity) * BigInt(rate.amountIdr);

  // Weight is in hundredths of a kilogram; adding 50 rounds halves up.
  return rate.unit === 'kg' ? (product + 50n) / 100n : product;
}

function toInteger(amount: bigint): number {
  if (amount > MAX_INTEGER) {
    throw badRequest('The ticket amount is too large');
  }

  return Number(amount);
}

/** Prices each line with the shop's own rates, then adds the rounded amounts. */
export function quoteTicket(
  lines: { serviceId: string; quantity: number }[],
  rates: ServiceRate[],
): Quote {
  const ratesByService = new Map(rates.map((rate) => [rate.serviceId, rate]));
  let total = 0n;

  const quotedLines = lines.map(({ serviceId, quantity }) => {
    const rate = ratesByService.get(serviceId.toLowerCase());

    if (!rate) {
      throw badRequest('A line uses a service without a current rate');
    }

    const amount = lineAmount(quantity, rate);

    total += amount;

    return {
      serviceId: rate.serviceId,
      rateId: rate.rateId,
      label: rate.label,
      unit: rate.unit,
      quantity,
      unitPriceIdr: rate.amountIdr,
      amountIdr: toInteger(amount),
    };
  });

  return { lines: quotedLines, totalIdr: toInteger(total) };
}
