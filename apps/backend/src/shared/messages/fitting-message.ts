import { toWhatsappNumber } from './whatsapp-number';

export type MessageBasis = {
  whatsappUpdates: boolean;
  customerPhone: string | null;
  isReady: boolean;
  isOnHold: boolean;
  /** Collected, cancelled, or waiting for a check after a recovery. */
  isClosed: boolean;
};

export type FittingMessage = { kind: 'received' | 'ready'; phone: string };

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
};

/**
 * What the customer should know about the ticket as it is now, and at which
 * number. Null if nothing, such as while a hold keeps the laundry here.
 */
export function fittingMessage({
  whatsappUpdates,
  customerPhone,
  isReady,
  isOnHold,
  isClosed,
}: MessageBasis): FittingMessage | null {
  const phone = whatsappUpdates ? toWhatsappNumber(customerPhone) : null;

  if (!phone || isClosed || (isReady && isOnHold)) {
    return null;
  }

  return { kind: isReady ? 'ready' : 'received', phone };
}

export function isSameMessage(
  a: FittingMessage | null,
  b: FittingMessage | null,
): boolean {
  return a?.kind === b?.kind && a?.phone === b?.phone;
}

/** What to send because of a change, or null if there is no news. */
export function newMessage(
  before: FittingMessage | null,
  after: FittingMessage | null,
): FittingMessage | null {
  if (!after || isSameMessage(before, after)) {
    return null;
  }

  // That an order was taken in is only news again for a corrected number. A
  // reopened service isn't a reason to say it, and neither is a recovery.
  return after.kind === 'ready' || before?.kind === 'received' ? after : null;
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
  collectedAt: Date | null;
  cancelledAt: Date | null;
  openHoldCount: number;
  recoveryId: string | null;
};

/** For a ticket as lists have it. */
export function toSummaryBasis({
  whatsappUpdates,
  customerPhone,
  readyAt,
  collectedAt,
  cancelledAt,
  openHoldCount,
  recoveryId,
}: SummaryBasis): MessageBasis {
  return {
    whatsappUpdates,
    customerPhone,
    isReady: readyAt !== null,
    isOnHold: openHoldCount > 0,
    isClosed: Boolean(collectedAt ?? cancelledAt ?? recoveryId),
  };
}
