import { Injectable } from '@nestjs/common';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import type { Ticket, TicketCheckResult } from '../../../database/entities';
import { ErrorCodes, conflict } from '../../../shared/errors';
import { AuthorizeShopService } from '../../shop-session/services';
import { ChangeTicketService } from './change-ticket.service';
import { nextChangeTime } from './next-change-time';

export type CheckTicketInput = {
  /** Who the page was opened by. */
  membershipId: string;
  ticketId: string;
  actionId: string;
  result: TicketCheckResult;
};

@Injectable()
export class CheckTicketService {
  constructor(
    private readonly changeTicket: ChangeTicketService,
    private readonly authorizeShop: AuthorizeShopService,
  ) {}

  /**
   * Records what became of a ticket since the backup that it came back from.
   * This describes what has already happened. It never allows a handover.
   */
  async check(
    session: UserSession,
    { result, ...input }: CheckTicketInput,
  ): Promise<Ticket> {
    const { ticket: changed } = await this.changeTicket.change(
      session,
      {
        ...input,
        kind: 'ticket.check',
        content: [result],
        roles: ['owner'],
        isAllowedUnchecked: true,
      },
      (ticket, { transaction, access, action }) => {
        this.authorizeShop.requireServerApproval(access);
        requirePossible(ticket, result);

        // Nobody could pick anything up without paying first.
        const isPaidSince = result !== 'as_recorded' && !ticket.payment;

        return transaction.saveCheck(access, {
          ticketId: ticket.id,
          result,
          paidIdr: isPaidSince ? ticket.totalIdr : null,
          checkedAt: nextChangeTime(ticket),
          action,
        });
      },
    );

    return changed;
  }
}

function requirePossible(
  { recovery, payment, holds }: Ticket,
  result: TicketCheckResult,
): void {
  if (!recovery) {
    throw conflict(
      ErrorCodes.ALREADY_CHECKED,
      'This ticket has nothing left to check',
    );
  }

  if (result === 'paid' && payment) {
    throw conflict(
      ErrorCodes.ALREADY_PAID,
      'This ticket had been paid before the backup',
    );
  }

  if (result === 'handed_over' && holds.some(({ resolution }) => !resolution)) {
    throw conflict(
      ErrorCodes.ON_HOLD,
      'Settle the hold first, as it was settled before the handover',
    );
  }
}
