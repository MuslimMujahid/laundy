import { toWhatsappNumber } from './whatsapp-number';

export type MessageBasis = {
  whatsappUpdates: boolean;
  customerPhone: string | null;
  isReady: boolean;
  isOnHold: boolean;
  isPaid: boolean;
  /** Someone is bringing it to them. */
  isOut: boolean;
  isCollected: boolean;
  /** Cancelled, or waiting for a check after a recovery. */
  isVoid: boolean;
};

export type FittingMessage = {
  kind: 'received' | 'ready' | 'on_the_way' | 'paid';
  phone: string;
};

/** To send as soon as possible, and not at all once it is old news. */
export type QueuedMessage = FittingMessage & {
  queuedAt: Date;
  sendBefore: Date;
};

const HOUR = 60 * 60_000;

/** Afterwards the customer has been here, or has called. */
const FRESH_FOR: Record<FittingMessage['kind'], number> = {
  received: 6 * HOUR,
  ready: 20 * HOUR,
  on_the_way: 3 * HOUR,
  paid: 20 * HOUR,
};

/**
 * What the customer should know about the ticket as it is now, and at which
 * number. A hold keeps the laundry here, but a payment stays a payment.
 */
export function fittingMessages(basis: MessageBasis): FittingMessage[] {
  const { isReady, isOnHold, isPaid, isOut, isCollected, isVoid } = basis;

  const phone = basis.whatsappUpdates
    ? toWhatsappNumber(basis.customerPhone)
    : null;

  if (!phone || isVoid) {
    return [];
  }

  const messages: FittingMessage[] = [];

  if (!isCollected && !(isReady && isOnHold)) {
    messages.push({
      kind: isOut ? 'on_the_way' : isReady ? 'ready' : 'received',
      phone,
    });
  }

  if (isPaid) {
    messages.push({ kind: 'paid', phone });
  }

  return messages;
}

/** Whether this message fits the ticket as it is now. */
export function isFitting(
  { kind, phone }: FittingMessage,
  basis: MessageBasis,
): boolean {
  return fittingMessages(basis).some(
    (message) => message.kind === kind && message.phone === phone,
  );
}

/** What to send because of a change. `before` is null for a new ticket. */
export function newMessages(
  before: MessageBasis | null,
  after: MessageBasis,
): FittingMessage[] {
  // One message is enough for an order that was paid at once. It says so.
  if (!before) {
    return fittingMessages(after).filter(({ kind }) => kind !== 'paid');
  }

  const wasReceived = fittingMessages(before).some(
    ({ kind }) => kind === 'received',
  );

  const isNews: Record<FittingMessage['kind'], boolean> = {
    // Only news again for a corrected number. A reopened service isn't a
    // reason to say it, and neither is a recovery.
    received: wasReceived,
    // Staff call when it came back, to agree on another time.
    ready: !before.isOut,
    on_the_way: true,
    // What a check after a recovery finds out was paid earlier.
    paid: !before.isPaid && !before.isVoid,
  };

  return fittingMessages(after).filter(
    (message) => isNews[message.kind] && !isFitting(message, before),
  );
}

export function toQueued(message: FittingMessage, now: Date): QueuedMessage {
  return {
    ...message,
    queuedAt: now,
    sendBefore: new Date(now.getTime() + FRESH_FOR[message.kind]),
  };
}

type SummaryBasis = Pick<MessageBasis, 'whatsappUpdates' | 'customerPhone'> & {
  readyAt: Date | null;
  outAt: Date | null;
  collectedAt: Date | null;
  cancelledAt: Date | null;
  openHoldCount: number;
  recoveryId: string | null;
  payment: object | null;
};

/** For a ticket as lists have it. */
export function toSummaryBasis({
  whatsappUpdates,
  customerPhone,
  readyAt,
  outAt,
  collectedAt,
  cancelledAt,
  openHoldCount,
  recoveryId,
  payment,
}: SummaryBasis): MessageBasis {
  return {
    whatsappUpdates,
    customerPhone,
    isReady: readyAt !== null,
    isOnHold: openHoldCount > 0,
    isPaid: payment !== null,
    isOut: outAt !== null,
    isCollected: collectedAt !== null,
    isVoid: Boolean(cancelledAt ?? recoveryId),
  };
}
