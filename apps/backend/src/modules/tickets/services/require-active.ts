import type { Ticket } from '../../../database/entities';
import { ErrorCodes } from '../../../shared/errors';
import { conflict } from './conflict';

/** Nothing about a ticket changes once the owner has cancelled it. */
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

/**
 * Only an unpaid ticket can be corrected or cancelled, and only by someone who
 * has seen its latest values.
 */
export function requireCorrectable(
  ticket: Ticket,
  expectedRevision: number,
): void {
  requireActive(ticket);

  if (ticket.payment) {
    throw conflict(ErrorCodes.ALREADY_PAID, 'This ticket has been paid');
  }

  if (ticket.revision !== expectedRevision) {
    throw conflict(
      ErrorCodes.TICKET_CHANGED,
      'This ticket has been corrected since it was shown',
    );
  }
}
