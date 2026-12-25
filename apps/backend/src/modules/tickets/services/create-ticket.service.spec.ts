import { jest } from '@jest/globals';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import type { ShopAccess } from '../../../database/entities';
import type {
  CreateTicketData,
  IIntakeTransaction,
  ITicketRepository,
} from '../../../database/interfaces';
import { AuthorizeShopService } from '../../shop-session/services';
import { CreateTicketService } from './create-ticket.service';

const NOW = new Date('2026-12-25T07:00:00.000Z');

const access: ShopAccess = {
  providerId: 'provider',
  shopId: 'shop',
  shopName: 'Shop',
  timeZone: 'Asia/Jakarta',
  membershipId: 'membership',
  roles: ['counter'],
  context: 'shop',
};

const unused = () => Promise.reject(new Error('not used'));

/** Saves with a promise at this time and returns what would be stored. */
async function saveWithPromise(promisedAt: Date) {
  const created: CreateTicketData[] = [];

  const intake: IIntakeTransaction = {
    findAccess: () => Promise.resolve(access),
    lockShop: () => Promise.resolve(),
    findAction: () => Promise.resolve(null),
    findCurrentRates: () =>
      Promise.resolve({
        version: 1,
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
    createTicket: (_, data) => {
      created.push(data);

      return Promise.resolve({
        ...data,
        id: 'ticket',
        reference: 'W-0001',
        readyAt: null,
        lines: [],
        changes: [],
      });
    },
  };

  const repository: ITicketRepository = {
    findByReference: unused,
    findAction: unused,
    findList: unused,
    search: unused,
    runIntake: (work) => work(intake),
    runProgressChange: unused,
  };

  const service = new CreateTicketService(
    repository,
    new AuthorizeShopService({ find: unused }),
  );

  const session = {
    session: { id: 'session' },
    user: { id: 'user' },
  } as UserSession;

  await service.create(session, {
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
