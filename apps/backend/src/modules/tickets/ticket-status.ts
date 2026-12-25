import type { LineProgress, Ticket, TicketLine } from '../../database/entities';

/** Received until work starts, and ready only once every line is. */
export function ticketStatus(
  lines: Pick<TicketLine, 'progress'>[],
): LineProgress {
  if (lines.every(({ progress }) => progress === 'ready')) {
    return 'ready';
  }

  return lines.every(({ progress }) => progress === 'received')
    ? 'received'
    : 'in_progress';
}

export function withStatus(ticket: Ticket) {
  return { ...ticket, status: ticketStatus(ticket.lines) };
}
