import { Injectable } from '@nestjs/common';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import type { Ticket } from '../../../database/entities';
import { AuthorizeShopService } from '../../shop-session/services';
import { ChangeTicketService } from './change-ticket.service';
import { nextChangeTime } from './next-change-time';
import { requireCorrectable } from './require-active';

export type CancelTicketInput = {
  /** Who the page was opened by. */
  membershipId: string;
  ticketId: string;
  actionId: string;
  expectedRevision: number;
  reason: string;
};

@Injectable()
export class CancelTicketService {
  constructor(
    private readonly changeTicket: ChangeTicketService,
    private readonly authorizeShop: AuthorizeShopService,
  ) {}

  /** Ends an unpaid ticket for good. Its history and reference stay. */
  async cancel(
    session: UserSession,
    { expectedRevision, reason, ...input }: CancelTicketInput,
  ): Promise<Ticket> {
    const { ticket: changed } = await this.changeTicket.change(
      session,
      {
        ...input,
        kind: 'ticket.cancel',
        content: [expectedRevision, reason],
        roles: ['owner'],
      },
      (ticket, { transaction, access, action }) => {
        this.authorizeShop.requireServerApproval(access);
        requireCorrectable(ticket, expectedRevision);

        return transaction.saveCancellation(access, {
          ticketId: ticket.id,
          reason,
          cancelledAt: nextChangeTime(ticket),
          action,
        });
      },
    );

    return changed;
  }
}
