import { jest } from '@jest/globals';
import {
  accessAs,
  authorizeShop,
  fakeTicketRepository,
  fakeTicketTransaction,
  LAST_CHANGE,
  startedTicket,
  userSession,
} from '../../../../test/service-fixtures';
import type { Ticket } from '../../../database/entities';
import type { SaveLineChangeData } from '../../../database/interfaces';
import { ChangeLineProgressService } from './change-line-progress.service';

/** Finishes the only line at this time and returns what would be stored. */
async function finishAt(now: Date, ticket: Ticket = startedTicket) {
  jest.useFakeTimers({ now });

  const saved: SaveLineChangeData[] = [];

  const transaction = fakeTicketTransaction(accessAs('processing'), ticket, {
    saveLineChange: (_, data) => {
      saved.push(data);

      return Promise.resolve(ticket);
    },
  });

  const service = new ChangeLineProgressService(
    fakeTicketRepository({ runTicketChange: (work) => work(transaction) }),
    authorizeShop,
  );

  await service.change(userSession, {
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

  it('is later than a payment when the clock was set back', async () => {
    const recordedAt = new Date(LAST_CHANGE.getTime() + 60_000);

    const paidTicket: Ticket = {
      ...startedTicket,
      payment: {
        actionId: 'paid',
        amountIdr: 25_000,
        staffName: 'Staff',
        recordedAt,
      },
    };

    await expect(finishAt(LAST_CHANGE, paidTicket)).resolves.toMatchObject([
      { changedAt: new Date(recordedAt.getTime() + 1) },
    ]);
  });
});
