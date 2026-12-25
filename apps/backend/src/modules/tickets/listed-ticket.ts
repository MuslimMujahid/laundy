import type { TicketSummary } from '../../database/entities';
import { ticketStatus } from './ticket-status';

/** A ticket in a list. The phone number isn't needed there, so it's left out. */
export function toListedTicket(ticket: TicketSummary, now: Date) {
  return {
    id: ticket.id,
    reference: ticket.reference,
    customerName: ticket.customerName,
    intakeAt: ticket.intakeAt,
    promisedAt: ticket.promisedAt,
    timeZone: ticket.timeZone,
    readyAt: ticket.readyAt,
    collectedAt: ticket.collectedAt,
    status: ticketStatus(ticket.lines, ticket.collectedAt !== null),
    /** The laundry must not be handed over until the owner has settled it. */
    isOnHold: ticket.openHoldCount > 0,
    /** Late only once the promise has passed, and never when ready. */
    isOverdue: ticket.readyAt === null && ticket.promisedAt < now,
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

export type ListedTicket = ReturnType<typeof toListedTicket>;
export type FoundTicket = ReturnType<typeof toFoundTicket>;
