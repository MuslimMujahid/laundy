import type { LineProgress, Ticket, TicketLine } from '../../database/entities';

export type TicketStatus = LineProgress | 'collected';

/**
 * Received until work starts, ready only once every service is, and collected
 * once the customer has picked it up.
 */
export function ticketStatus(
  lines: Pick<TicketLine, 'progress'>[],
  isCollected: boolean,
): TicketStatus {
  if (isCollected) {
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
    status: ticketStatus(ticket.lines, ticket.collection !== null),
  };
}
