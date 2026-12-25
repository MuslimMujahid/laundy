import { Injectable } from '@nestjs/common';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import type { Ticket } from '../../../database/entities';
import { ErrorCodes } from '../../../shared/errors';
import { AuthorizeShopService } from '../../shop-session/services';
import { badRequest } from './bad-request';
import { ChangeTicketService } from './change-ticket.service';
import { conflict } from './conflict';
import { nextChangeTime } from './next-change-time';
import { requireNotCancelled } from './require-active';

export type RecordPaymentInput = {
  /** Who the page was opened by. */
  membershipId: string;
  ticketId: string;
  actionId: string;
  /** What staff confirmed they received. */
  amountIdr: number;
};

@Injectable()
export class RecordPaymentService {
  constructor(
    private readonly changeTicket: ChangeTicketService,
    private readonly authorizeShop: AuthorizeShopService,
  ) {}

  /** Records the one full payment of a ticket. */
  async record(
    session: UserSession,
    { amountIdr, ...input }: RecordPaymentInput,
  ): Promise<Ticket> {
    const { ticket: changed } = await this.changeTicket.change(
      session,
      {
        ...input,
        kind: 'ticket.pay',
        content: [amountIdr],
        roles: ['counter'],
      },
      (ticket, { transaction, access, action }) => {
        this.authorizeShop.requireServerApproval(access);

        requireNotCancelled(ticket);

        if (ticket.payment) {
          throw conflict(
            ErrorCodes.ALREADY_PAID,
            'This ticket has already been paid',
          );
        }

        if (amountIdr !== ticket.totalIdr) {
          throw badRequest(
            "This isn't the ticket's total. It may have been corrected",
          );
        }

        return transaction.savePayment(access, {
          ticketId: ticket.id,
          amountIdr,
          recordedAt: nextChangeTime(ticket),
          action,
        });
      },
    );

    return changed;
  }
}
