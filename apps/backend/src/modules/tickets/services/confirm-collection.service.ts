import { Injectable } from '@nestjs/common';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import { ErrorCodes } from '../../../shared/errors';
import { AuthorizeShopService } from '../../shop-session/services';
import {
  ChangeTicketService,
  type ChangeResult,
} from './change-ticket.service';
import { conflict } from './conflict';
import { nextChangeTime } from './next-change-time';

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

  /** Records the one handover of a ticket that is ready and paid. */
  confirm(
    session: UserSession,
    input: ConfirmCollectionInput,
  ): Promise<ChangeResult> {
    return this.changeTicket.change(
      session,
      { ...input, kind: 'ticket.collect', content: [], roles: ['counter'] },
      (ticket, { transaction, access, action }) => {
        this.authorizeShop.requireServerApproval(access);

        if (ticket.collection) {
          throw conflict(
            ErrorCodes.ALREADY_COLLECTED,
            'This ticket has already been collected',
          );
        }

        if (ticket.lines.some(({ progress }) => progress !== 'ready')) {
          throw conflict(
            ErrorCodes.NOT_READY,
            'A service on this ticket is unfinished',
          );
        }

        if (!ticket.payment) {
          throw conflict(ErrorCodes.NOT_PAID, 'This ticket has not been paid');
        }

        return transaction.saveCollection(access, {
          ticketId: ticket.id,
          collectedAt: nextChangeTime(ticket),
          action,
        });
      },
    );
  }
}
