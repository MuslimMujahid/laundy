import {
  fittingMessages,
  newMessages,
  toQueued,
  type FittingMessage,
  type MessageBasis,
} from './fitting-message';

const agreed: MessageBasis = {
  whatsappUpdates: true,
  customerPhone: '0812 3456 7890',
  isReady: false,
  isOnHold: false,
  isPaid: false,
  isOut: false,
  isCollected: false,
  isVoid: false,
};

const received: FittingMessage = { kind: 'received', phone: '6281234567890' };
const ready: FittingMessage = { kind: 'ready', phone: '6281234567890' };

const onTheWay: FittingMessage = {
  kind: 'on_the_way',
  phone: '6281234567890',
};

const paid: FittingMessage = { kind: 'paid', phone: '6281234567890' };

describe('fittingMessages', () => {
  it('fit what happened to the order so far', () => {
    expect(fittingMessages(agreed)).toEqual([received]);
    expect(fittingMessages({ ...agreed, isOnHold: true })).toEqual([received]);
    expect(fittingMessages({ ...agreed, isReady: true })).toEqual([ready]);
  });

  it.each([
    ['here', {}, [received, paid]],
    ['ready', { isReady: true }, [ready, paid]],
    ['on its way', { isReady: true, isOut: true }, [onTheWay, paid]],
    ['ready but on hold', { isReady: true, isOnHold: true }, [paid]],
    ['collected', { isReady: true, isCollected: true }, [paid]],
  ])('also fit a paid order that is %s', (_, change, expected) => {
    expect(fittingMessages({ ...agreed, isPaid: true, ...change })).toEqual(
      expected,
    );
  });

  it.each([
    ['the customer did not agree', { whatsappUpdates: false, isPaid: true }],
    ['there is no usable number', { customerPhone: '021 555 1234' }],
    ['it was collected', { isReady: true, isCollected: true }],
    ['it was cancelled or is unchecked', { isVoid: true, isPaid: true }],
    ['a hold keeps it here', { isReady: true, isOnHold: true }],
  ])('are none if %s', (_, change) => {
    expect(fittingMessages({ ...agreed, ...change })).toEqual([]);
  });
});

describe('newMessages', () => {
  const isReady = true;
  const isPaid = true;
  const isOut = true;
  const isVoid = true;
  const isOnHold = true;
  const customerPhone = '0813 0000 0000';
  const corrected = { ...received, phone: '6281300000000' };

  it.each([
    ['everything got ready', {}, { isReady }, [ready]],
    ['the last hold was settled', { isReady, isOnHold }, { isReady }, [ready]],
    ['the number was corrected', {}, { customerPhone }, [corrected]],
    ['nothing changed for them', { isReady }, { isReady }, []],
    ['a service was reopened', { isReady }, {}, []],
    ['a check after a recovery', { isVoid }, {}, []],
    ['a check that found a ready order', { isVoid }, { isReady }, [ready]],
    ['a check that found a payment', { isVoid }, { isPaid }, []],
    ['they paid', {}, { isPaid }, [paid]],
    [
      'they paid while it was on hold',
      { isReady, isOnHold },
      { isReady, isOnHold, isPaid },
      [paid],
    ],
    ['a paid order got ready', { isPaid }, { isPaid, isReady }, [ready]],
    ['it left', { isReady, isPaid }, { isReady, isPaid, isOut }, [onTheWay]],
    [
      'it was brought back',
      { isReady, isPaid, isOut },
      { isReady, isPaid },
      [],
    ],
    [
      'they collected it',
      { isReady, isPaid },
      { isReady, isPaid, isCollected: true },
      [],
    ],
  ])('after %s', (_, before, after, expected) => {
    expect(
      newMessages({ ...agreed, ...before }, { ...agreed, ...after }),
    ).toEqual(expected);
  });

  it('confirm a new order', () => {
    expect(newMessages(null, agreed)).toEqual([received]);
  });
});

describe('toQueued', () => {
  const now = new Date('2026-12-28T07:00:00.000Z');

  it('drops old news', () => {
    expect(toQueued(received, now).sendBefore).toEqual(
      new Date('2026-12-28T13:00:00.000Z'),
    );

    expect(toQueued(onTheWay, now).sendBefore).toEqual(
      new Date('2026-12-28T10:00:00.000Z'),
    );

    for (const message of [ready, paid]) {
      expect(toQueued(message, now).sendBefore).toEqual(
        new Date('2026-12-29T03:00:00.000Z'),
      );
    }
  });
});
