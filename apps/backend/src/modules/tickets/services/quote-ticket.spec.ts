import type { ServiceRate } from '../../../database/entities';
import { quoteTicket } from './quote-ticket';

function rate(
  serviceId: string,
  unit: ServiceRate['unit'],
  amountIdr: number,
): ServiceRate {
  return { rateId: `${serviceId}-rate`, serviceId, label: '', unit, amountIdr };
}

const washing = rate('washing', 'kg', 7000);
const ironing = rate('ironing', 'kg', 4000);
const bedCover = rate('bed-cover', 'piece', 25_000);

function amounts(...args: Parameters<typeof quoteTicket>): number[] {
  return quoteTicket(...args).lines.map(({ amountIdr }) => amountIdr);
}

/** Matches an ApiException, whose text is in its response body. */
function refusal(message: string): Error {
  return expect.objectContaining({
    response: { error: { code: 'BAD_REQUEST', message, details: {} } },
  }) as Error;
}

describe('quoteTicket', () => {
  it('prices the PRD example at Rp54,000', () => {
    const lines = [
      { serviceId: 'washing', quantity: 300 },
      { serviceId: 'bed-cover', quantity: 1 },
      { serviceId: 'ironing', quantity: 200 },
    ];

    const quote = quoteTicket(lines, [washing, bedCover, ironing]);

    expect(quote.lines.map(({ amountIdr }) => amountIdr)).toEqual([
      21_000, 25_000, 8000,
    ]);

    expect(quote.totalIdr).toBe(54_000);
  });

  it.each([
    // 0.01 kg at Rp7,050 is Rp70.50.
    [1, 7050, 71],
    // 0.01 kg at Rp7,049 is Rp70.49.
    [1, 7049, 70],
    // 0.33 kg at Rp7,000 is exactly Rp2,310.
    [33, 7000, 2310],
  ])('rounds %d hundredths of a kg at Rp%d to Rp%d', (quantity, price, idr) => {
    const rates = [rate('washing', 'kg', price)];

    expect(amounts([{ serviceId: 'washing', quantity }], rates)).toEqual([idr]);
  });

  it('adds lines after rounding each one', () => {
    // Two lines of Rp70.50 are Rp71 each. Rounding their sum would give Rp141.
    const line = { serviceId: 'washing', quantity: 1 };
    const quote = quoteTicket([line, line], [rate('washing', 'kg', 7050)]);

    expect(quote.totalIdr).toBe(142);
  });

  it('accepts the largest amount and rejects one rupiah more', () => {
    const line = { serviceId: 'bed-cover', quantity: 1 };
    const largest = rate('bed-cover', 'piece', 2_147_483_647);

    expect(quoteTicket([line], [largest]).totalIdr).toBe(2_147_483_647);

    expect(() =>
      quoteTicket(
        [line, { serviceId: 'one', quantity: 1 }],
        [largest, rate('one', 'piece', 1)],
      ),
    ).toThrow(refusal('The ticket amount is too large'));
  });

  it('rejects a service without a current rate', () => {
    expect(() =>
      quoteTicket([{ serviceId: 'unknown', quantity: 1 }], [washing]),
    ).toThrow(refusal('A line uses a service without a current rate'));
  });
});
