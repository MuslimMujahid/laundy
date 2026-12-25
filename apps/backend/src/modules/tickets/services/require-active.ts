import type { Ticket } from '../../../database/entities';
import { ErrorCodes } from '../../../shared/errors';
import { conflict } from './conflict';

/** Nothing about a ticket changes once the customer has picked it up. */
export function requireActive({ collection }: Ticket): void {
  if (collection) {
    throw conflict(
      ErrorCodes.ALREADY_COLLECTED,
      'This ticket has already been collected',
    );
  }
}
