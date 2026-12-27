import type { Ticket } from '../../../database/entities';
import { ErrorCodes, conflict } from '../../../shared/errors';

/** Nothing about a ticket changes once it has been cancelled. */
export function requireNotCancelled({ cancellation }: Ticket): void {
  if (cancellation) {
    throw conflict(ErrorCodes.CANCELLED, 'This ticket has been cancelled');
  }
}

/** Nor once the customer has picked it up. */
export function requireActive(ticket: Ticket): void {
  requireNotCancelled(ticket);

  if (ticket.collection) {
    throw conflict(
      ErrorCodes.ALREADY_COLLECTED,
      'This ticket has already been collected',
    );
  }
}

/** Only for someone who has seen what the ticket says now. */
export function requireLatest(ticket: Ticket, expectedRevision: number): void {
  if (ticket.revision !== expectedRevision) {
    throw conflict(
      ErrorCodes.TICKET_CHANGED,
      'This ticket has been corrected since it was shown',
    );
  }
}
