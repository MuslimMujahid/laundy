import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import type { Ticket } from '../../../database/entities';
import {
  TICKET_REPOSITORY,
  type ITicketRepository,
} from '../../../database/interfaces';
import { ApiException, ErrorCodes } from '../../../shared/errors';
import { AuthorizeShopService } from '../../shop-session/services';
import { nextChangeTime } from './next-change-time';
import { notFound } from './not-found';
import { fingerprintOf, requireSameContent } from './repeated-action';

export type RecordPaymentInput = {
  /** Who the page was opened by. */
  membershipId: string;
  ticketId: string;
  actionId: string;
  /** What staff confirmed they received. */
  amountIdr: number;
};

const PAY_TICKET = 'ticket.pay';

@Injectable()
export class RecordPaymentService {
  constructor(
    @Inject(TICKET_REPOSITORY)
    private readonly ticketRepository: ITicketRepository,
    private readonly authorizeShop: AuthorizeShopService,
  ) {}

  /**
   * Records the one full payment of a ticket. A repeat returns the ticket as it
   * is now, so it is checked before anything the first request changed.
   */
  record(session: UserSession, input: RecordPaymentInput): Promise<Ticket> {
    const { ticketId, actionId, amountIdr } = input;

    const fingerprint = fingerprintOf([
      PAY_TICKET,
      ticketId.toLowerCase(),
      amountIdr,
    ]);

    return this.ticketRepository.runTicketChange(async (transaction) => {
      const access = this.authorizeShop.requireAtShopAs(
        input.membershipId,
        await transaction.findAccess(session.session.id, session.user.id),
        ['counter'],
      );

      await transaction.lockShop(access);

      const existing = await transaction.findAction(access, actionId);

      if (existing) {
        return requireSameContent(existing, fingerprint);
      }

      this.authorizeShop.requireServerApproval(access);

      const ticket = await transaction.findTicket(access, ticketId);

      if (!ticket) {
        throw notFound('No ticket has this ID');
      }

      if (ticket.payment) {
        throw new ApiException({
          code: ErrorCodes.ALREADY_PAID,
          message: 'This ticket has already been paid',
          status: HttpStatus.CONFLICT,
        });
      }

      if (amountIdr !== ticket.totalIdr) {
        throw new ApiException({
          code: ErrorCodes.BAD_REQUEST,
          message: "The amount must be the ticket's total",
          status: HttpStatus.BAD_REQUEST,
        });
      }

      return transaction.savePayment(access, {
        ticketId: ticket.id,
        amountIdr,
        recordedAt: nextChangeTime(ticket),
        action: {
          actionId,
          kind: PAY_TICKET,
          fingerprint,
          membershipId: access.membershipId,
          sessionId: session.session.id,
        },
      });
    });
  }
}
