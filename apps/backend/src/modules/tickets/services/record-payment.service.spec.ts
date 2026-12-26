import { jest } from '@jest/globals';
import {
  accessAs,
  authorizeShop,
  changeTicketWith,
  LAST_CHANGE,
  noPhotos,
  startedTicket,
  userSession,
} from '../../../../test/service-fixtures';
import type { Ticket } from '../../../database/entities';
import type { SavePaymentData } from '../../../database/interfaces';
import { RecordPaymentService } from './record-payment.service';

/** Records the full payment at this time and returns what would be stored. */
async function payAt(now: Date, ticket: Ticket = startedTicket) {
  jest.useFakeTimers({ now });

  const saved: SavePaymentData[] = [];

  const changeTicket = changeTicketWith(accessAs('counter'), ticket, {
    savePayment: (_, data) => {
      saved.push(data);

      return Promise.resolve(ticket);
    },
  });

  const service = new RecordPaymentService(
    changeTicket,
    authorizeShop,
    noPhotos,
  );

  await service.record(userSession, {
    ticketId: 'ticket',
    actionId: 'action',
    membershipId: 'membership',
    amountIdr: ticket.totalIdr,
    method: 'cash',
  });

  return saved;
}

describe('RecordPaymentService', () => {
  afterEach(() => {
    jest.useRealTimers();
  });

  it('records the payment at the time it was confirmed', async () => {
    const now = new Date('2026-12-25T07:30:00.000Z');

    await expect(payAt(now)).resolves.toMatchObject([
      { amountIdr: 25_000, recordedAt: now },
    ]);
  });

  it('is later than the last change when the clock was set back', async () => {
    const twoSecondsBefore = new Date(LAST_CHANGE.getTime() - 2000);

    await expect(payAt(twoSecondsBefore)).resolves.toMatchObject([
      { recordedAt: new Date(LAST_CHANGE.getTime() + 1) },
    ]);
  });

  it('is later than intake when nothing has started', async () => {
    const { intakeAt } = startedTicket;

    await expect(
      payAt(new Date(intakeAt.getTime() - 2000), {
        ...startedTicket,
        changes: [],
      }),
    ).resolves.toMatchObject([
      { recordedAt: new Date(intakeAt.getTime() + 1) },
    ]);
  });
});
