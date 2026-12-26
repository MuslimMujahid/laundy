import { Injectable } from '@nestjs/common';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import type { HoldKind, Ticket } from '../../../database/entities';
import { ErrorCodes, conflict } from '../../../shared/errors';
import { AuthorizeShopService } from '../../shop-session/services';
import { ChangeTicketService } from './change-ticket.service';
import { nextChangeTime } from './next-change-time';
import { requireActive } from './require-active';

export type OpenHoldInput = {
  /** Who the page was opened by. */
  membershipId: string;
  ticketId: string;
  actionId: string;
  kind: HoldKind;
  reason: string;
};

@Injectable()
export class OpenHoldService {
  constructor(
    private readonly changeTicket: ChangeTicketService,
    private readonly authorizeShop: AuthorizeShopService,
  ) {}

  /** Stops the handover of a ticket until the owner has settled it. */
  async open(
    session: UserSession,
    { kind, reason, ...input }: OpenHoldInput,
  ): Promise<Ticket> {
    const { ticket: changed } = await this.changeTicket.change(
      session,
      {
        ...input,
        kind: 'ticket.hold',
        content: [kind, reason],
        roles: ['counter', 'owner'],
        // A hold only ever stops a handover.
        isAllowedUnchecked: true,
      },
      (ticket, { transaction, access, action }) => {
        this.authorizeShop.requireServerApproval(access);
        requireActive(ticket);

        const isHeld = ticket.holds.some(
          (hold) => hold.kind === kind && !hold.resolution,
        );

        if (isHeld) {
          throw conflict(
            ErrorCodes.ALREADY_HELD,
            'This ticket is already on hold for this',
          );
        }

        return transaction.saveHold(access, {
          ticketId: ticket.id,
          kind,
          reason,
          openedAt: nextChangeTime(ticket),
          action,
        });
      },
    );

    return changed;
  }
}
