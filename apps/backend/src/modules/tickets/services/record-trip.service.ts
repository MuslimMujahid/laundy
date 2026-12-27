import { Injectable } from '@nestjs/common';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import type {
  DeliveryTrip,
  Ticket,
  TripOutcome,
} from '../../../database/entities';
import {
  ErrorCodes,
  badRequest,
  conflict,
  notFound,
} from '../../../shared/errors';
import { AuthorizeShopService } from '../../shop-session/services';
import {
  ChangeTicketService,
  type ChangeResult,
} from './change-ticket.service';
import { nextChangeTime } from './next-change-time';
import {
  requireAtCounter,
  requireLatest,
  requireNoHold,
  requireNotCancelled,
  requireReleasable,
} from './require-active';

export type DepartInput = {
  /** Who the page was opened by. */
  membershipId: string;
  ticketId: string;
  actionId: string;
  /** So that nobody leaves with an address from before a change. */
  expectedRevision: number;
  /** The membership of someone at the shop. */
  courierId?: string;
  /** For anyone else. */
  courierName?: string;
};

export type EndTripInput = {
  /** Who the page was opened by. */
  membershipId: string;
  ticketId: string;
  /** The action that recorded the departure. */
  tripId: string;
  actionId: string;
  result: TripOutcome['result'];
  /** Required if it was delivered. */
  receivedBy?: string;
  /** Required if it was brought back. */
  reason?: string;
};

@Injectable()
export class RecordTripService {
  constructor(
    private readonly changeTicket: ChangeTicketService,
    private readonly authorizeShop: AuthorizeShopService,
  ) {}

  /** Records who takes a ticket that is ready, paid and not on hold. */
  depart(session: UserSession, input: DepartInput): Promise<ChangeResult> {
    const { expectedRevision, courierId, courierName, ...change } = input;

    if ((courierId === undefined) === (courierName === undefined)) {
      throw badRequest('Either someone of the shop takes it, or someone else');
    }

    return this.changeTicket.change(
      session,
      {
        ...change,
        kind: 'ticket.depart',
        content: [
          expectedRevision,
          courierId?.toLowerCase() ?? null,
          courierName ?? null,
        ],
        roles: ['counter'],
      },
      async (ticket, { transaction, access, action }) => {
        this.authorizeShop.requireServerApproval(access);
        requireAtCounter(ticket);

        if (!ticket.delivery) {
          throw conflict(
            ErrorCodes.NOT_FOR_DELIVERY,
            'The customer collects this ticket at the shop',
          );
        }

        requireReleasable(ticket);
        requireLatest(ticket, expectedRevision);

        const name =
          courierName ??
          (courierId && (await transaction.findStaffName(access, courierId)));

        if (!name) {
          throw badRequest('Nobody at this shop has this membership');
        }

        return transaction.saveDeparture(access, {
          ticketId: ticket.id,
          courierName: name,
          courierId: courierId ?? null,
          departedAt: nextChangeTime(ticket),
          action,
        });
      },
    );
  }

  /**
   * Records what staff heard about a trip. A delivered ticket counts as handed
   * over, and one that was brought back is ready at the shop again.
   */
  async end(session: UserSession, input: EndTripInput): Promise<Ticket> {
    const { result, receivedBy, reason, ...change } = input;
    const tripId = input.tripId.toLowerCase();

    const outcome = {
      result,
      receivedBy: result === 'delivered' ? (receivedBy ?? null) : null,
      returnReason: result === 'brought_back' ? (reason ?? null) : null,
    };

    const { ticket: changed } = await this.changeTicket.change(
      session,
      {
        ...change,
        kind: 'ticket.end-trip',
        content: [tripId, result, outcome.receivedBy, outcome.returnReason],
        roles: ['counter'],
      },
      (ticket, { transaction, access, action }) => {
        this.authorizeShop.requireServerApproval(access);
        requireNotCancelled(ticket);

        requireOpen(
          ticket,
          ticket.trips.find(({ actionId }) => actionId === tripId),
        );

        requireNoHold(ticket);

        return transaction.saveTripOutcome(access, {
          ...outcome,
          ticketId: ticket.id,
          tripId,
          endedAt: nextChangeTime(ticket),
          action,
        });
      },
    );

    return changed;
  }
}

function requireOpen({ collection }: Ticket, trip?: DeliveryTrip): void {
  if (!trip) {
    throw notFound('This ticket has no such trip');
  }

  if (trip.outcome) {
    throw collection
      ? conflict(
          ErrorCodes.ALREADY_COLLECTED,
          'This ticket has already been handed over',
        )
      : conflict(
          ErrorCodes.TRIP_ENDED,
          'Someone has already recorded how this trip ended',
        );
  }
}
