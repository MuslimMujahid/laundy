import { Injectable } from '@nestjs/common';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import type { PaymentMethod, Ticket } from '../../../database/entities';
import { ErrorCodes, badRequest, conflict } from '../../../shared/errors';
import { AuthorizeShopService } from '../../shop-session/services';
import { ChangeTicketService } from './change-ticket.service';
import { nextChangeTime } from './next-change-time';
import { requireAtCounter, requireLatest } from './require-active';

/** A shop can't send a QRIS payment back the way it came. */
export type RefundMethod = Exclude<PaymentMethod, 'qris'>;

export type CancelTicketInput = {
  /** Who the page was opened by. */
  membershipId: string;
  ticketId: string;
  actionId: string;
  expectedRevision: number;
  reason: string;
  /** How the money was given back. Only for a ticket that was paid. */
  refundMethod?: RefundMethod;
};

/**
 * All of the money goes back, and staff have to say how. A colleague may have
 * just taken it, so whoever saw the ticket unpaid gets to know that first.
 */
function requireSettled({ payment }: Ticket, refundMethod?: RefundMethod) {
  if (payment && !refundMethod) {
    throw conflict(
      ErrorCodes.ALREADY_PAID,
      'This ticket has been paid. Give the money back, then cancel it',
    );
  }

  if (!payment && refundMethod) {
    throw badRequest(
      "This ticket hasn't been paid, so nothing can be returned",
    );
  }
}

@Injectable()
export class CancelTicketService {
  constructor(
    private readonly changeTicket: ChangeTicketService,
    private readonly authorizeShop: AuthorizeShopService,
  ) {}

  /**
   * Ends a ticket for good. Its history, reference and payment stay. Counter
   * staff can do this when no owner is there, but not while an owner still has
   * to decide about a dispute or a lost ticket.
   */
  async cancel(
    session: UserSession,
    { expectedRevision, reason, refundMethod, ...input }: CancelTicketInput,
  ): Promise<Ticket> {
    const { ticket: changed } = await this.changeTicket.change(
      session,
      {
        ...input,
        kind: 'ticket.cancel',
        content: [
          expectedRevision,
          reason,
          ...(refundMethod ? [refundMethod] : []),
        ],
        roles: ['counter', 'owner'],
      },
      (ticket, { transaction, access, action }) => {
        this.authorizeShop.requireServerApproval(access);
        requireAtCounter(ticket);

        if (
          !access.roles.includes('owner') &&
          ticket.holds.some(({ resolution }) => !resolution)
        ) {
          throw conflict(
            ErrorCodes.ON_HOLD,
            'Only the owner can cancel a ticket that is on hold',
          );
        }

        requireSettled(ticket, refundMethod);
        requireLatest(ticket, expectedRevision);

        return transaction.saveCancellation(access, {
          ticketId: ticket.id,
          reason,
          refundMethod: refundMethod ?? null,
          cancelledAt: nextChangeTime(ticket),
          action,
        });
      },
    );

    return changed;
  }
}
