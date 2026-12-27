import type { TicketSummary } from '../../database/entities';
import { isWaitingForCall } from './ticket-messages';
import { ticketStatus } from './ticket-status';

/** A ticket in a list. The phone number isn't needed there, so it's left out. */
export function toListedTicket(ticket: TicketSummary, now: Date) {
  const isCancelled = ticket.cancelledAt !== null;

  return {
    id: ticket.id,
    reference: ticket.reference,
    customerName: ticket.customerName,
    intakeAt: ticket.intakeAt,
    promisedAt: ticket.promisedAt,
    timeZone: ticket.timeZone,
    totalIdr: ticket.totalIdr,
    isPaid: ticket.payment !== null,
    readyAt: ticket.readyAt,
    collectedAt: ticket.collectedAt,
    cancelledAt: ticket.cancelledAt,
    /** Null if the customer collects it at the shop. */
    deliverAt: ticket.deliverAt,
    status: ticketStatus(ticket.lines, {
      isCollected: ticket.collectedAt !== null,
      isCancelled,
      isOut: ticket.outAt !== null,
    }),
    /** The laundry must not be handed over until the owner has settled it. */
    isOnHold: !isCancelled && ticket.openHoldCount > 0,
    /** Nothing may happen with it until an owner has checked it. */
    isUnchecked: ticket.recoveryId !== null,
    /** Late only once the promise has passed, and never when ready. */
    isOverdue:
      !isCancelled && ticket.readyAt === null && ticket.promisedAt < now,
    /** Not with the customer yet, though it should be. */
    isLateForDelivery:
      !isCancelled &&
      ticket.collectedAt === null &&
      ticket.deliverAt !== null &&
      ticket.deliverAt < now,
    /** The customer expects a message that it is ready, but got none. */
    needsCall: isWaitingForCall(ticket, now),
    unfinishedServices: ticket.lines
      .filter(({ progress }) => progress !== 'ready')
      .map(({ label }) => label),
  };
}

/** A search result also has the phone number, to tell namesakes apart. */
export function toFoundTicket(ticket: TicketSummary, now: Date) {
  return {
    ...toListedTicket(ticket, now),
    customerPhone: ticket.customerPhone,
  };
}

/**
 * For an owner elsewhere. Who the customer is stays at the shop, so this names
 * every field that may leave it.
 */
export function toOverviewTicket(ticket: TicketSummary, now: Date) {
  const {
    reference,
    promisedAt,
    timeZone,
    readyAt,
    deliverAt,
    status,
    isOnHold,
    isUnchecked,
    isLateForDelivery,
    unfinishedServices,
  } = toListedTicket(ticket, now);

  return {
    reference,
    promisedAt,
    timeZone,
    readyAt,
    deliverAt,
    status,
    isOnHold,
    isUnchecked,
    isLateForDelivery,
    unfinishedServices,
  };
}

export type ListedTicket = ReturnType<typeof toListedTicket>;
export type FoundTicket = ReturnType<typeof toFoundTicket>;
