import { jest } from '@jest/globals';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import type { ShopAccess, Ticket } from '../../../database/entities';
import type {
  IProgressTransaction,
  ITicketRepository,
  SaveLineChangeData,
} from '../../../database/interfaces';
import { AuthorizeShopService } from '../../shop-session/services';
import { ChangeLineProgressService } from './change-line-progress.service';

const LAST_CHANGE = new Date('2026-12-25T07:12:00.000Z');

const access: ShopAccess = {
  providerId: 'provider',
  shopId: 'shop',
  shopName: 'Shop',
  timeZone: 'Asia/Jakarta',
  membershipId: 'membership',
  roles: ['processing'],
  context: 'shop',
};

const ticket: Ticket = {
  id: 'ticket',
  reference: 'W-0001',
  customerName: 'Ibu Sari',
  customerPhone: null,
  intakeAt: new Date('2026-12-25T07:00:00.000Z'),
  promisedAt: new Date('2026-12-28T07:00:00.000Z'),
  timeZone: 'Asia/Jakarta',
  totalIdr: 25_000,
  readyAt: null,
  lines: [
    {
      id: 'line',
      serviceId: 'bed-cover',
      label: 'Bed Cover',
      unit: 'piece',
      quantity: 1,
      unitPriceIdr: 25_000,
      amountIdr: 25_000,
      progress: 'in_progress',
      revision: 2,
      completedAt: null,
    },
  ],
  changes: [
    {
      actionId: 'earlier',
      lineId: 'line',
      kind: 'start',
      reason: null,
      staffName: 'Staff',
      changedAt: LAST_CHANGE,
    },
  ],
};

const unused = () => Promise.reject(new Error('not used'));

/** Finishes the only line at this time and returns what would be stored. */
async function finishAt(now: Date) {
  jest.useFakeTimers({ now });

  const saved: SaveLineChangeData[] = [];

  const transaction: IProgressTransaction = {
    findAccess: () => Promise.resolve(access),
    lockShop: () => Promise.resolve(),
    findAction: () => Promise.resolve(null),
    findTicket: () => Promise.resolve(ticket),
    saveLineChange: (_, data) => {
      saved.push(data);

      return Promise.resolve(ticket);
    },
  };

  const repository: ITicketRepository = {
    findByReference: unused,
    findAction: unused,
    findList: unused,
    search: unused,
    runIntake: unused,
    runProgressChange: (work) => work(transaction),
  };

  const service = new ChangeLineProgressService(
    repository,
    new AuthorizeShopService({ find: unused }),
  );

  const session = {
    session: { id: 'session' },
    user: { id: 'user' },
  } as UserSession;

  await service.change(session, {
    ticketId: 'ticket',
    lineId: 'line',
    actionId: 'action',
    membershipId: 'membership',
    change: 'finish',
    expectedRevision: 2,
  });

  return saved;
}

describe('ChangeLineProgressService', () => {
  afterEach(() => {
    jest.useRealTimers();
  });

  it('makes the ticket ready at the time of the last finish', async () => {
    const now = new Date('2026-12-25T07:30:00.000Z');

    await expect(finishAt(now)).resolves.toMatchObject([
      { changedAt: now, readyAt: now, line: { completedAt: now } },
    ]);
  });

  it('keeps changes in order when the clock was set back', async () => {
    const twoSecondsBefore = new Date(LAST_CHANGE.getTime() - 2000);
    const justAfter = new Date(LAST_CHANGE.getTime() + 1);

    await expect(finishAt(twoSecondsBefore)).resolves.toMatchObject([
      { changedAt: justAfter, readyAt: justAfter },
    ]);
  });
});
