import {
  fittingMessage,
  newMessage,
  toQueued,
  type FittingMessage,
  type MessageBasis,
} from './fitting-message';

const agreed: MessageBasis = {
  whatsappUpdates: true,
  customerPhone: '0812 3456 7890',
  isReady: false,
  isOnHold: false,
  isClosed: false,
};

const received: FittingMessage = { kind: 'received', phone: '6281234567890' };
const ready: FittingMessage = { kind: 'ready', phone: '6281234567890' };

describe('fittingMessage', () => {
  it('fits what happened to the order so far', () => {
    expect(fittingMessage(agreed)).toEqual(received);
    expect(fittingMessage({ ...agreed, isOnHold: true })).toEqual(received);
    expect(fittingMessage({ ...agreed, isReady: true })).toEqual(ready);
  });

  it.each([
    ['the customer did not agree', { whatsappUpdates: false }],
    ['there is no usable number', { customerPhone: '021 555 1234' }],
    ['it was collected or cancelled', { isClosed: true }],
    ['a hold keeps it here', { isReady: true, isOnHold: true }],
  ])('is nothing if %s', (_, change) => {
    expect(fittingMessage({ ...agreed, ...change })).toBeNull();
  });
});

describe('newMessage', () => {
  const corrected = { ...received, phone: '6281300000000' };

  it.each([
    ['everything got ready', received, ready, ready],
    ['the last hold of a ready order was settled', null, ready, ready],
    ['the number was corrected', received, corrected, corrected],
    ['nothing changed for the customer', ready, ready, null],
    ['a service was reopened', ready, received, null],
    ['an unfinished order was checked after a recovery', null, received, null],
    ['the order was collected', ready, null, null],
  ])('after %s', (_, before, after, expected) => {
    expect(newMessage(before, after)).toEqual(expected);
  });
});

describe('toQueued', () => {
  const now = new Date('2026-12-28T07:00:00.000Z');

  it('drops old news', () => {
    expect(toQueued(received, now).sendBefore).toEqual(
      new Date('2026-12-28T13:00:00.000Z'),
    );

    expect(toQueued(ready, now).sendBefore).toEqual(
      new Date('2026-12-29T03:00:00.000Z'),
    );
  });
});
