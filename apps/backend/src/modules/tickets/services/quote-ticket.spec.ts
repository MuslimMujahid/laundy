import type { Promo, ServiceRate } from '../../../database/entities';
import { calculateDiscount } from './discount';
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

const promo = (terms: Partial<Promo>): Promo => ({
  id: 'promo',
  name: 'Promo Januari',
  percent: null,
  amountIdr: null,
  minimumIdr: null,
  services: [],
  firstDay: null,
  lastDay: null,
  ...terms,
});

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

  it('023 A1: takes 10% off the PRD example', () => {
    const lines = [
      { serviceId: 'washing', quantity: 300 },
      { serviceId: 'bed-cover', quantity: 1 },
      { serviceId: 'ironing', quantity: 200 },
    ];

    expect(
      quoteTicket(lines, [washing, bedCover, ironing], promo({ percent: 10 })),
    ).toMatchObject({
      promoId: 'promo',
      discountIdr: 5400,
      totalIdr: 48_600,
    });
  });

  it("refuses a promo that doesn't fit", () => {
    expect(() =>
      quoteTicket(
        [{ serviceId: 'bed-cover', quantity: 1 }],
        [bedCover],
        promo({ percent: 10, minimumIdr: 25_001 }),
      ),
    ).toThrow(refusal("This promo doesn't fit the order"));
  });
});

// The page has the same cases in `promo.spec.ts`.
describe('023 A5: calculateDiscount', () => {
  const LINES = [
    { serviceId: 'washing', amountIdr: 21_050 },
    { serviceId: 'bed-cover', amountIdr: 25_000 },
    { serviceId: 'ironing', amountIdr: 8000 },
  ];

  const ONLY_IRONING = [{ serviceId: 'ironing', label: 'Ironing' }];
  const ONLY_WASHING = [{ serviceId: 'washing', label: 'Washing' }];

  it.each<[string, Partial<Promo>, number]>([
    // 1% of Rp21,050 is Rp210.50, and of Rp54,050 it is Rp540.50.
    ['a half up', { percent: 1, services: ONLY_WASHING }, 211],
    ['the sum once', { percent: 1 }, 541],
    ['below a half down', { percent: 3, services: ONLY_WASHING }, 632],
    ['an amount', { amountIdr: 10_000 }, 10_000],
    [
      'no more than its services',
      { amountIdr: 9000, services: ONLY_IRONING },
      8000,
    ],
    ['all of one service', { percent: 100, services: ONLY_IRONING }, 8000],
    ['at the minimum', { amountIdr: 1000, minimumIdr: 54_050 }, 1000],
    ['a rupiah below the minimum', { amountIdr: 1000, minimumIdr: 54_051 }, 0],
    [
      'the minimum of its services',
      { percent: 10, minimumIdr: 8001, services: ONLY_IRONING },
      0,
    ],
    [
      'a service that is not there',
      { percent: 10, services: [{ serviceId: 'shoes', label: 'Shoes' }] },
      0,
    ],
    ['never the whole order', { percent: 100 }, 0],
    ['an amount above the order', { amountIdr: 54_050 }, 0],
    ['all but one rupiah', { amountIdr: 54_049 }, 54_049],
  ])('takes off %s', (_, terms, discountIdr) => {
    expect(calculateDiscount(promo(terms), LINES)).toBe(discountIdr);
  });
});
