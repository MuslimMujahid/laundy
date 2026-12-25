import type { Ticket, TicketAction } from '../../../database/entities';
import { requireSameFingerprint } from '../../../shared/actions';

/** The ticket of an action sent before, if this request is the same one. */
export function requireSameContent(
  existing: TicketAction,
  fingerprint: string,
): Ticket {
  requireSameFingerprint(existing, fingerprint, {
    reference: existing.ticket.reference,
  });

  return existing.ticket;
}
