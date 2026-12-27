import type { LineProgress, Ticket, TicketLine } from '../../database/entities';
import { describeMessages } from './ticket-messages';

export type TicketStatus =
  LineProgress | 'out_for_delivery' | 'collected' | 'cancelled';

/**
 * Received until work starts, and ready only once every service is. On the way
 * to the customer while a trip has no result, and in the end collected or
 * cancelled for good. A delivered ticket counts as collected.
 */
export function ticketStatus(
  lines: Pick<TicketLine, 'progress'>[],
  now: { isCollected: boolean; isCancelled: boolean; isOut: boolean },
): TicketStatus {
  if (now.isCancelled) {
    return 'cancelled';
  }

  if (now.isCollected) {
    return 'collected';
  }

  if (now.isOut) {
    return 'out_for_delivery';
  }

  if (lines.every(({ progress }) => progress === 'ready')) {
    return 'ready';
  }

  return lines.every(({ progress }) => progress === 'received')
    ? 'received'
    : 'in_progress';
}

export function withStatus(ticket: Ticket) {
  return {
    ...ticket,
    messages: describeMessages(ticket, new Date()),
    status: ticketStatus(ticket.lines, {
      isCollected: ticket.collection !== null,
      isCancelled: ticket.cancellation !== null,
      isOut: ticket.outAt !== null,
    }),
  };
}
