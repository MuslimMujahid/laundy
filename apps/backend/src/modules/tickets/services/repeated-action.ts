import { createHash } from 'node:crypto';
import { HttpStatus } from '@nestjs/common';
import type { Ticket, TicketAction } from '../../../database/entities';
import { ApiException, ErrorCodes } from '../../../shared/errors';

/** Tells a repeated request from a changed one without storing its content. */
export function fingerprintOf(content: unknown[]): string {
  return createHash('sha256').update(JSON.stringify(content)).digest('hex');
}

/** The ticket of an action sent before, if this request is the same one. */
export function requireSameContent(
  existing: TicketAction,
  fingerprint: string,
): Ticket {
  if (existing.fingerprint !== fingerprint) {
    throw new ApiException({
      code: ErrorCodes.ACTION_CONTENT_MISMATCH,
      message: 'This action ID was already used for something else',
      details: { reference: existing.ticket.reference },
      status: HttpStatus.CONFLICT,
    });
  }

  return existing.ticket;
}
