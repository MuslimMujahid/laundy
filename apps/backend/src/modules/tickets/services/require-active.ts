import type { Ticket } from '../../../database/entities';
import { ErrorCodes, conflict } from '../../../shared/errors';

/** Nothing about a ticket changes once it has been cancelled. */
export function requireNotCancelled({ cancellation }: Ticket): void {
  if (cancellation) {
    throw conflict(ErrorCodes.CANCELLED, 'This ticket has been cancelled');
  }
}

/** Nor once the customer has it. */
export function requireActive(ticket: Ticket): void {
  requireNotCancelled(ticket);

  if (ticket.collection) {
    throw conflict(
      ErrorCodes.ALREADY_COLLECTED,
      'This ticket has already been collected',
    );
  }
}

/** For a change that needs the laundry, or that a courier would miss. */
export function requireAtCounter(ticket: Ticket): void {
  requireActive(ticket);

  if (ticket.outAt) {
    throw conflict(
      ErrorCodes.OUT_FOR_DELIVERY,
      'This ticket is on its way to the customer',
    );
  }
}

export function requireNoHold({ holds }: Ticket): void {
  if (holds.some(({ resolution }) => !resolution)) {
    throw conflict(
      ErrorCodes.ON_HOLD,
      'This ticket is on hold until the owner has settled it',
    );
  }
}

/** What has to be true before laundry leaves the shop, whoever takes it. */
export function requireReleasable(ticket: Ticket): void {
  requireNoHold(ticket);

  if (ticket.lines.some(({ progress }) => progress !== 'ready')) {
    throw conflict(
      ErrorCodes.NOT_READY,
      'A service on this ticket is unfinished',
    );
  }

  if (!ticket.payment) {
    throw conflict(ErrorCodes.NOT_PAID, 'This ticket has not been paid');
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
