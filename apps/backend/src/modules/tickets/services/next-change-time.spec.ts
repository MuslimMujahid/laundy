import { jest } from '@jest/globals';
import { LAST_CHANGE, startedTicket } from '../../../../test/service-fixtures';
import type { Correction, Ticket } from '../../../database/entities';
import { nextChangeTime } from './next-change-time';

const later = (minutes: number) =>
  new Date(LAST_CHANGE.getTime() + minutes * 60_000);

function correctionAt(correctedAt: Date): Correction {
  const { customerName, customerPhone, promisedAt, totalIdr } = startedTicket;

  const details = {
    customerName,
    customerPhone,
    promisedAt,
    totalIdr,
    discountIdr: 0,
  };

  return {
    actionId: 'correction',
    revision: 2,
    reason: 'Weighed again',
    before: details,
    after: details,
    lines: [],
    staffName: 'Owner',
    correctedAt,
  };
}

describe('nextChangeTime', () => {
  beforeEach(() => {
    jest.useFakeTimers({ now: LAST_CHANGE });
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('is now when the clock has moved on', () => {
    jest.setSystemTime(later(5));

    expect(nextChangeTime(startedTicket)).toEqual(later(5));
  });

  it('is later than the newest correction when the clock was set back', () => {
    const ticket: Ticket = {
      ...startedTicket,
      corrections: [correctionAt(later(2)), correctionAt(later(1))],
    };

    expect(nextChangeTime(ticket)).toEqual(new Date(later(2).getTime() + 1));
  });
});
