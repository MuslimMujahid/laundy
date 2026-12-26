import { Injectable } from '@nestjs/common';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import type { Hold, HoldProof, Ticket } from '../../../database/entities';
import {
  ErrorCodes,
  badRequest,
  conflict,
  notFound,
} from '../../../shared/errors';
import { AuthorizeShopService } from '../../shop-session/services';
import { ChangeTicketService } from './change-ticket.service';
import { nextChangeTime } from './next-change-time';
import { requireNotCancelled } from './require-active';

export type ResolveHoldInput = {
  /** Who the page was opened by. */
  membershipId: string;
  ticketId: string;
  /** The action that opened the hold. */
  holdId: string;
  actionId: string;
  note: string;
  /** Required for a lost ticket, and only allowed there. */
  proof?: HoldProof | null;
};

@Injectable()
export class ResolveHoldService {
  constructor(
    private readonly changeTicket: ChangeTicketService,
    private readonly authorizeShop: AuthorizeShopService,
  ) {}

  /**
   * Records what the owner accepted. This only ends the hold. Counter staff
   * still have to confirm the collection.
   */
  async resolve(
    session: UserSession,
    { note, proof = null, ...input }: ResolveHoldInput,
  ): Promise<Ticket> {
    const holdId = input.holdId.toLowerCase();

    const { ticket: changed } = await this.changeTicket.change(
      session,
      {
        ...input,
        kind: 'ticket.resolve-hold',
        content: [holdId, note, proof],
        roles: ['owner'],
        // The ticket's check still stops its handover.
        isAllowedUnchecked: true,
      },
      (ticket, { transaction, access, action }) => {
        this.authorizeShop.requireServerApproval(access);
        requireNotCancelled(ticket);

        const hold = ticket.holds.find(({ actionId }) => actionId === holdId);

        if (!hold) {
          throw notFound('This ticket has no such hold');
        }

        if (hold.resolution) {
          throw conflict(
            ErrorCodes.HOLD_RESOLVED,
            'This hold has already been settled',
          );
        }

        requireFittingProof(ticket, hold, proof);

        return transaction.saveHoldResolution(access, {
          ticketId: ticket.id,
          holdId,
          note,
          proof,
          resolvedAt: nextChangeTime(ticket),
          action,
        });
      },
    );

    return changed;
  }
}

function requireFittingProof(
  { customerPhone }: Ticket,
  { kind }: Hold,
  proof: HoldProof | null,
): void {
  const refusal =
    kind === 'lost_ticket'
      ? whyNotProof(proof, customerPhone)
      : proof && 'A dispute is settled without a proof';

  if (refusal) {
    throw badRequest(refusal);
  }
}

function whyNotProof(
  proof: HoldProof | null,
  customerPhone: string | null,
): string | null {
  if (!proof) {
    return 'A lost ticket needs a proof';
  }

  return proof === 'phone_check' && !customerPhone
    ? 'This ticket has no phone number to check'
    : null;
}
