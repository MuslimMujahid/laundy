import { jest } from '@jest/globals';
import {
  accessAs,
  authorizeShop,
  fakeTicketRepository,
  userSession,
} from '../../../../test/service-fixtures';
import type { Promo } from '../../../database/entities';
import type {
  CreateTicketData,
  IIntakeTransaction,
} from '../../../database/interfaces';
import { KeepPhotosService } from '../../payments/services';
import { CreateTicketService } from './create-ticket.service';

const NOW = new Date('2026-12-25T07:00:00.000Z');

const PROMO: Promo = {
  id: 'promo',
  name: 'Promo Natal',
  percent: 10,
  amountIdr: null,
  minimumIdr: null,
  services: [],
  firstDay: '2026-12-25',
  lastDay: '2026-12-25',
};

type SaveOptions = { promoId?: string; timeZone?: string };

/** Saves with a promise at this time and returns what would be stored. */
async function saveWithPromise(
  promisedAt: Date,
  { promoId, timeZone = 'Asia/Jakarta' }: SaveOptions = {},
) {
  const created: CreateTicketData[] = [];

  const intake: IIntakeTransaction = {
    findAccess: () => Promise.resolve({ ...accessAs('counter'), timeZone }),
    lockShop: () => Promise.resolve(),
    findAction: () => Promise.resolve(null),
    findCurrentRates: () =>
      Promise.resolve({
        version: 1,
        setAt: new Date(),
        staffName: null,
        rates: [
          {
            rateId: 'rate',
            serviceId: 'bed-cover',
            label: 'Bed Cover',
            unit: 'piece',
            amountIdr: 25_000,
          },
        ],
      }),
    findValidPromos: (_, day) =>
      Promise.resolve(day === PROMO.firstDay ? [PROMO] : []),
    findDeliverySettings: () => Promise.resolve(null),
    findPickup: () => Promise.reject(new Error('not used')),
    queueMessage: () => Promise.reject(new Error('not used')),
    createTicket: (_, data) => {
      created.push(data);

      return Promise.resolve({
        ...data,
        id: 'ticket',
        reference: 'W-0001',
        readyAt: null,
        outAt: null,
        fee: null,
        pickup: null,
        deliveryChanges: [],
        trips: [],
        lines: [],
        discount: null,
        holds: [],
        changes: [],
        payment: null,
        collection: null,
        revision: 1,
        corrections: [],
        cancellation: null,
        recovery: null,
        checks: [],
        messages: [],
      });
    },
  };

  const service = new CreateTicketService(
    fakeTicketRepository({ runIntake: (work) => work(intake) }),
    authorizeShop,
    new KeepPhotosService({
      save: () => Promise.reject(new Error('not used')),
      read: () => Promise.reject(new Error('not used')),
      remove: () => Promise.reject(new Error('not used')),
    }),
  );

  await service.create(userSession, {
    actionId: 'action',
    membershipId: 'membership',
    rateListVersion: 1,
    customerName: 'Ibu Sari',
    promisedAt,
    lines: [{ serviceId: 'bed-cover', quantity: 1 }],
    promoId,
  });

  return created;
}

describe('CreateTicketService', () => {
  beforeEach(() => {
    jest.useFakeTimers({ now: NOW });
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('refuses a promise at the moment of intake', async () => {
    await expect(saveWithPromise(NOW)).rejects.toMatchObject({
      response: {
        error: { message: 'The promised time must be later than now' },
      },
    });
  });

  it('accepts a promise one millisecond later', async () => {
    const promisedAt = new Date(NOW.getTime() + 1);

    await expect(saveWithPromise(promisedAt)).resolves.toMatchObject([
      { intakeAt: NOW, promisedAt },
    ]);
  });

  // A save repeated after an upgrade must still match its first attempt.
  it('keeps the fingerprint of the same content the same', async () => {
    const [created] = await saveWithPromise(
      new Date('2026-12-28T07:00:00.000Z'),
    );

    expect(created?.action.fingerprint).toBe(
      '21fac6f8956b91e34ee2d93b57af528aa993d4bfc0368494ea283274e7b48d01',
    );
  });

  describe("024 A6: a promo's days", () => {
    const LATER = new Date('2026-12-28T07:00:00.000Z');

    it.each([
      ['Asia/Jakarta', '2026-12-24T16:59:59.999Z', false],
      ['Asia/Jakarta', '2026-12-24T17:00:00.000Z', true],
      ['Asia/Jakarta', '2026-12-25T16:59:59.999Z', true],
      ['Asia/Jakarta', '2026-12-25T17:00:00.000Z', false],
      ['Asia/Jayapura', '2026-12-24T15:00:00.000Z', true],
      ['Asia/Jayapura', '2026-12-25T15:00:00.000Z', false],
    ])('in %s at %s: %s', async (timeZone, now, isValid) => {
      jest.setSystemTime(new Date(now));
      const saving = saveWithPromise(LATER, { promoId: 'promo', timeZone });

      if (isValid) {
        await expect(saving).resolves.toMatchObject([
          { promoId: 'promo', discountIdr: 2500, totalIdr: 22_500 },
        ]);
      } else {
        await expect(saving).rejects.toMatchObject({
          response: { error: { code: 'PROMO_NOT_VALID' } },
        });
      }
    });
  });
});
