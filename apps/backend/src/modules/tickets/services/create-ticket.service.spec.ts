import { jest } from '@jest/globals';
import {
  accessAs,
  authorizeShop,
  fakeTicketRepository,
  userSession,
} from '../../../../test/service-fixtures';
import type {
  CreateTicketData,
  IIntakeTransaction,
} from '../../../database/interfaces';
import { KeepPhotosService } from '../../payments/services';
import { CreateTicketService } from './create-ticket.service';

const NOW = new Date('2026-12-25T07:00:00.000Z');

/** Saves with a promise at this time and returns what would be stored. */
async function saveWithPromise(promisedAt: Date) {
  const created: CreateTicketData[] = [];

  const intake: IIntakeTransaction = {
    findAccess: () => Promise.resolve(accessAs('counter')),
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
    queueMessage: () => Promise.reject(new Error('not used')),
    createTicket: (_, data) => {
      created.push(data);

      return Promise.resolve({
        ...data,
        id: 'ticket',
        reference: 'W-0001',
        readyAt: null,
        lines: [],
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
});
