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
    method: 'cash',
    hasPhoto: false,
    missingPhotoReason: null,
    staffName: 'Staff',
    recordedAt: PAID_AT,
  },
};

describe('ConfirmCollectionService', () => {
  afterEach(() => {
    jest.useRealTimers();
  });

  /** When a collection is saved while the clock is back at `LAST_CHANGE`. */
  async function collectedAt(ticket: Ticket): Promise<Date[]> {
    jest.useFakeTimers({ now: LAST_CHANGE });

    const saved: SaveCollectionData[] = [];

    const changeTicket = changeTicketWith(accessAs('counter'), ticket, {
      saveCollection: (_, data) => {
        saved.push(data);

        return Promise.resolve(ticket);
      },
    });

    await new ConfirmCollectionService(changeTicket, authorizeShop).confirm(
      userSession,
      { ticketId: 'ticket', actionId: 'action', membershipId: 'membership' },
    );

    return saved.map((data) => data.collectedAt);
  }

  it('is later than the payment when the clock was set back', async () => {
    await expect(collectedAt(readyTicket)).resolves.toEqual([
      new Date(PAID_AT.getTime() + 1),
    ]);
  });

  it('is later than a settled hold when the clock was set back', async () => {
    const resolvedAt = new Date(PAID_AT.getTime() + 120_000);

    const ticket: Ticket = {
      ...readyTicket,
      holds: [
        {
          actionId: 'hold',
          kind: 'dispute',
          reason: 'A button is missing',
          staffName: 'Staff',
          openedAt: new Date(PAID_AT.getTime() + 60_000),
          resolution: {
            actionId: 'settled',
            note: 'A new button',
            proof: null,
            staffName: 'Owner',
            resolvedAt,
          },
        },
      ],
    };

    await expect(collectedAt(ticket)).resolves.toEqual([
      new Date(resolvedAt.getTime() + 1),
    ]);
  });
});
