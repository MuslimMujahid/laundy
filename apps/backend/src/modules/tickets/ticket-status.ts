import type { LineProgress, Ticket, TicketLine } from '../../database/entities';

export type TicketStatus = LineProgress | 'collected' | 'cancelled';

/**
 * Received until work starts, ready only once every service is, and then
 * collected or cancelled for good.
 */
export function ticketStatus(
  lines: Pick<TicketLine, 'progress'>[],
  ended: { isCollected: boolean; isCancelled: boolean },
): TicketStatus {
  if (ended.isCancelled) {
    return 'cancelled';
  }

  if (ended.isCollected) {
    return 'collected';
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
    status: ticketStatus(ticket.lines, {
      isCollected: ticket.collection !== null,
      isCancelled: ticket.cancellation !== null,
    }),
  };
}
