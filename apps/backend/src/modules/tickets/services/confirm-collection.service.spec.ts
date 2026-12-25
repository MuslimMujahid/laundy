import { jest } from '@jest/globals';
import {
  accessAs,
  authorizeShop,
  changeTicketWith,
  LAST_CHANGE,
  startedTicket,
  userSession,
} from '../../../../test/service-fixtures';
import type { Ticket } from '../../../database/entities';
import type { SaveCollectionData } from '../../../database/interfaces';
import { ConfirmCollectionService } from './confirm-collection.service';

const PAID_AT = new Date(LAST_CHANGE.getTime() + 60_000);

const readyTicket: Ticket = {
  ...startedTicket,
  readyAt: LAST_CHANGE,
  lines: startedTicket.lines.map((line) => ({ ...line, progress: 'ready' })),
  payment: {
    actionId: 'paid',
    amountIdr: 25_000,
    staffName: 'Staff',
    recordedAt: PAID_AT,
  },
};

describe('ConfirmCollectionService', () => {
  afterEach(() => {
    jest.useRealTimers();
  });

  it('is later than the payment when the clock was set back', async () => {
    jest.useFakeTimers({ now: LAST_CHANGE });

    const saved: SaveCollectionData[] = [];

    const changeTicket = changeTicketWith(accessAs('counter'), readyTicket, {
      saveCollection: (_, data) => {
        saved.push(data);

        return Promise.resolve(readyTicket);
      },
    });

    await new ConfirmCollectionService(changeTicket, authorizeShop).confirm(
      userSession,
      { ticketId: 'ticket', actionId: 'action', membershipId: 'membership' },
    );

    expect(saved).toMatchObject([
      { collectedAt: new Date(PAID_AT.getTime() + 1) },
    ]);
  });
});
