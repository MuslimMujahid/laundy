import { Injectable } from '@nestjs/common';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import { ErrorCodes, conflict } from '../../../shared/errors';
import { AuthorizeShopService } from '../../shop-session/services';
import {
  ChangeTicketService,
  type ChangeResult,
} from './change-ticket.service';
import { nextChangeTime } from './next-change-time';
import { requireAtCounter, requireReleasable } from './require-active';

export type ConfirmCollectionInput = {
  /** Who the page was opened by. */
  membershipId: string;
  ticketId: string;
  actionId: string;
};

@Injectable()
export class ConfirmCollectionService {
  constructor(
    private readonly changeTicket: ChangeTicketService,
    private readonly authorizeShop: AuthorizeShopService,
  ) {}

  /** Records the one handover of a ticket that is ready, paid and not on hold. */
  confirm(
    session: UserSession,
    input: ConfirmCollectionInput,
  ): Promise<ChangeResult> {
    return this.changeTicket.change(
      session,
      { ...input, kind: 'ticket.collect', content: [], roles: ['counter'] },
      (ticket, { transaction, access, action }) => {
        this.authorizeShop.requireServerApproval(access);

        requireAtCounter(ticket);

        if (ticket.delivery) {
          throw conflict(
            ErrorCodes.FOR_DELIVERY,
            'This ticket is for delivery. Change it to collection first',
          );
        }

        requireReleasable(ticket);

        return transaction.saveCollection(access, {
          ticketId: ticket.id,
          collectedAt: nextChangeTime(ticket),
          action,
        });
      },
    );
  }
}
