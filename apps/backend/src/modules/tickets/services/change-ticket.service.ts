import { Inject, Injectable } from '@nestjs/common';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import type { ShopAccess, StaffRole, Ticket } from '../../../database/entities';
import {
  TICKET_REPOSITORY,
  type ActionData,
  type ITicketRepository,
  type ITicketTransaction,
} from '../../../database/interfaces';
import { fingerprintOf } from '../../../shared/actions';
import { ErrorCodes, conflict, notFound } from '../../../shared/errors';
import { fittingMessage, newMessage, toQueued } from '../../../shared/messages';
import { AuthorizeShopService } from '../../shop-session/services';
import { toMessageBasis } from '../ticket-messages';
import { requireSameContent } from './repeated-action';

type TicketChange = {
  /** Who the page was opened by. */
  membershipId: string;
  ticketId: string;
  actionId: string;
  kind: string;
  /** What else was asked for. A repeat must have the same content. */
  content: unknown[];
  roles: StaffRole[];
  /**
   * Whether this is safe before an owner has checked a ticket that came back
   * from a backup. Almost nothing is, because it may have been paid or handed
   * over since then.
   */
  isAllowedUnchecked?: boolean;
};

export type ChangeResult = {
  /** The ticket as it is now. */
  ticket: Ticket;
  /** Whether an earlier request had already made this change. */
  isRepeat: boolean;
};

type ChangeContext = {
  transaction: ITicketTransaction;
  access: ShopAccess;
  action: ActionData;
};

@Injectable()
export class ChangeTicketService {
  constructor(
    @Inject(TICKET_REPOSITORY)
    private readonly ticketRepository: ITicketRepository,
    private readonly authorizeShop: AuthorizeShopService,
  ) {}

  /**
   * Makes one change to a ticket per action ID, while no other change at the
   * shop can happen. A repeat returns the ticket as it is now, so `apply` isn't
   * called and can't refuse because of what the first request changed. If the
   * change is news for the customer, a message about it is saved with it.
   */
  change(
    session: UserSession,
    { ticketId, actionId, kind, ...change }: TicketChange,
    apply: (ticket: Ticket, context: ChangeContext) => Promise<Ticket>,
  ): Promise<ChangeResult> {
    const fingerprint = fingerprintOf([
      kind,
      ticketId.toLowerCase(),
      ...change.content,
    ]);

    return this.ticketRepository.runTicketChange(async (transaction) => {
      const access = await this.authorizeShop.lockShop(
        transaction,
        session,
        (found) =>
          this.authorizeShop.requireAtShopAs(
            change.membershipId,
            found,
            change.roles,
          ),
      );

      const existing = await transaction.findAction(access, actionId);

      if (existing) {
        return {
          ticket: requireSameContent(existing, fingerprint),
          isRepeat: true,
        };
      }

      const ticket = await transaction.findTicket(access, ticketId);

      if (!ticket) {
        throw notFound('No ticket has this ID');
      }

      if (ticket.recovery && !change.isAllowedUnchecked) {
        throw conflict(
          ErrorCodes.NOT_CHECKED,
          'An owner first has to check what became of this ticket since the backup',
        );
      }

      const changed = await apply(ticket, {
        transaction,
        access,
        action: {
          actionId,
          kind,
          fingerprint,
          membershipId: access.membershipId,
          sessionId: session.session.id,
        },
      });

      const message = newMessage(
        fittingMessage(toMessageBasis(ticket)),
        fittingMessage(toMessageBasis(changed)),
      );

      return {
        ticket: message
          ? await transaction.queueMessage(
              access,
              changed.id,
              toQueued(message, new Date()),
            )
          : changed,
        isRepeat: false,
      };
    });
  }
}
