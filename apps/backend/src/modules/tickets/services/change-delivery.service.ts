import { Injectable } from '@nestjs/common';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import type {
  CustomerCheck,
  Delivery,
  DeliverySettings,
  DeliveryTerms,
  Ticket,
} from '../../../database/entities';
import { ErrorCodes, badRequest, conflict } from '../../../shared/errors';
import { AuthorizeShopService } from '../../shop-session/services';
import { ChangeTicketService } from './change-ticket.service';
import {
  changePickupFee,
  deliveryContent,
  requireFee,
  toDelivery,
  type DeliveryInput,
} from './delivery-terms';
import { nextChangeTime } from './next-change-time';
import { toPhoneDigits } from './phone-digits';
import { withFee } from './quote-ticket';
import {
  requireAtCounter,
  requireLatest,
  requireNoHold,
} from './require-active';

export type ChangeDeliveryInput = {
  /** Who the page was opened by. */
  membershipId: string;
  ticketId: string;
  actionId: string;
  expectedRevision: number;
  /** Null if the customer collects the order at the shop. */
  delivery: DeliveryInput | null;
  /**
   * Only for laundry that was fetched and that the customer collects. Left out
   * if its fee stays.
   */
  pickupFeeId?: string;
  /** Only for a ticket without a phone number, which then needs one. */
  customerPhone?: string;
  /** Whether staff made sure that a new address comes from the customer. */
  isConfirmed?: boolean;
};

@Injectable()
export class ChangeDeliveryService {
  constructor(
    private readonly changeTicket: ChangeTicketService,
    private readonly authorizeShop: AuthorizeShopService,
  ) {}

  /**
   * Changes where a ticket goes, and keeps what was there before. The total
   * follows until the ticket is paid. From then on it stays.
   */
  async change(
    session: UserSession,
    { expectedRevision, delivery, ...input }: ChangeDeliveryInput,
  ): Promise<Ticket> {
    const { membershipId, ticketId, actionId, isConfirmed = false } = input;
    const { pickupFeeId } = input;
    const addedPhone = input.customerPhone ?? null;

    const { ticket: changed } = await this.changeTicket.change(
      session,
      {
        membershipId,
        ticketId,
        actionId,
        kind: 'ticket.change-delivery',
        content: [
          expectedRevision,
          delivery && deliveryContent(delivery),
          addedPhone,
          isConfirmed,
          ...(pickupFeeId ? [pickupFeeId.toLowerCase()] : []),
        ],
        roles: ['counter'],
      },
      async (ticket, { transaction, access, action }) => {
        this.authorizeShop.requireServerApproval(access);
        requireAtCounter(ticket);
        requireNoHold(ticket);
        requireLatest(ticket, expectedRevision);

        if (pickupFeeId && (delivery || !ticket.pickup)) {
          throw badRequest('Only laundry that was fetched has a fee for that');
        }

        const before = termsOf(ticket);
        const settings = await transaction.findDeliverySettings(access);
        const changedAt = nextChangeTime(ticket);

        const after = delivery
          ? termsWith(
              ticket,
              toDelivery(delivery),
              requireFee(settings, delivery.feeId, ticket),
            )
          : termsWith(ticket, null, feeWithout(ticket, settings, pickupFeeId));

        if (ticket.payment && after.totalIdr !== before.totalIdr) {
          throw conflict(
            ErrorCodes.ALREADY_PAID,
            'This ticket has been paid, so its total stays',
          );
        }

        if (isSame(before, after)) {
          throw badRequest('This changes nothing about the delivery');
        }

        requirePossibleTime(ticket, after.delivery, changedAt);
        requireOneNumber(ticket, after.delivery, addedPhone);

        const checkedBy = checkOf(ticket, after.delivery);

        if (checkedBy && !isConfirmed) {
          throw badRequest('Make sure that the address is the customer’s');
        }

        return transaction.saveDeliveryChange(access, {
          ticketId: ticket.id,
          revision: ticket.revision + 1,
          before,
          after,
          checkedBy,
          addedPhone,
          addedPhoneDigits: addedPhone && toPhoneDigits(addedPhone),
          changedAt,
          action,
        });
      },
    );

    return changed;
  }
}

const termsOf = ({ delivery, fee, totalIdr }: Ticket): DeliveryTerms => ({
  delivery,
  fee,
  totalIdr,
});

const termsWith = (
  { fee: oldFee, totalIdr }: Ticket,
  delivery: Delivery | null,
  fee: DeliveryTerms['fee'],
): DeliveryTerms => ({
  delivery,
  fee,
  totalIdr: withFee(totalIdr - (oldFee?.amountIdr ?? 0), fee),
});

/** Nothing goes back once it was paid, and fetching it was work too. */
function feeWithout(
  ticket: Ticket,
  settings: DeliverySettings | null,
  pickupFeeId: string | undefined,
): DeliveryTerms['fee'] {
  if (ticket.pickup) {
    return changePickupFee(settings, pickupFeeId, ticket);
  }

  return ticket.payment ? ticket.fee : null;
}

const isSame = (before: DeliveryTerms, after: DeliveryTerms) =>
  before.fee?.id === after.fee?.id &&
  before.delivery?.address === after.delivery?.address &&
  before.delivery?.note === after.delivery?.note &&
  before.delivery?.deliverAt.getTime() === after.delivery?.deliverAt.getTime();

/** A finished order can go earlier than promised, but nothing leaves in the past. */
function requirePossibleTime(
  { delivery: before, promisedAt, readyAt }: Ticket,
  after: Delivery | null,
  now: Date,
): void {
  if (!after || after.deliverAt.getTime() === before?.deliverAt.getTime()) {
    return;
  }

  if (after.deliverAt <= now) {
    throw badRequest('The planned time must be later than now');
  }

  if (!readyAt && after.deliverAt < promisedAt) {
    throw badRequest('The laundry is only finished at the promised time');
  }
}

/** Nobody gets to replace the customer's number this way. */
function requireOneNumber(
  { customerPhone }: Ticket,
  delivery: Delivery | null,
  addedPhone: string | null,
): void {
  if (addedPhone && (customerPhone || !delivery)) {
    throw badRequest(
      'A number is only added to a ticket without one, for a delivery',
    );
  }

  if (delivery && !customerPhone && !addedPhone) {
    throw badRequest('A delivery needs a phone number');
  }
}

/** Null if the laundry doesn't go to another address than before. */
function checkOf(
  { delivery: before, customerPhone }: Ticket,
  after: Delivery | null,
): CustomerCheck | null {
  if (!after || after.address === before?.address) {
    return null;
  }

  return customerPhone ? 'phone_call' : 'ticket_shown';
}
