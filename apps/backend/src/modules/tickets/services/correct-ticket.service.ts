import { Injectable } from '@nestjs/common';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import type {
  LineCorrection,
  Ticket,
  TicketDetails,
} from '../../../database/entities';
import { ErrorCodes, badRequest, conflict } from '../../../shared/errors';
import { AuthorizeShopService } from '../../shop-session/services';
import { ChangeTicketService } from './change-ticket.service';
import { calculateDiscount } from './discount';
import { nextChangeTime } from './next-change-time';
import { toPhoneDigits } from './phone-digits';
import { priceLines, withFee } from './quote-ticket';
import { requireAtCounter, requireLatest } from './require-active';

/** Every value as it should be, whether it changes or not. */
export type CorrectTicketInput = {
  /** Who the page was opened by. */
  membershipId: string;
  ticketId: string;
  actionId: string;
  expectedRevision: number;
  reason: string;
  customerName: string;
  customerPhone?: string;
  promisedAt: Date;
  /** Every service of the ticket, once. */
  lines: CorrectedLine[];
};

type CorrectedLine = { lineId: string; quantity: number };

@Injectable()
export class CorrectTicketService {
  constructor(
    private readonly changeTicket: ChangeTicketService,
    private readonly authorizeShop: AuthorizeShopService,
  ) {}

  /** Puts an unpaid ticket right, and keeps what was there before. */
  async correct(
    session: UserSession,
    { expectedRevision, reason, ...input }: CorrectTicketInput,
  ): Promise<Ticket> {
    const { membershipId, ticketId, actionId } = input;
    const { customerName, customerPhone = null, promisedAt } = input;

    const quantities = input.lines.map(({ lineId, quantity }) => ({
      lineId: lineId.toLowerCase(),
      quantity,
    }));

    const { ticket: changed } = await this.changeTicket.change(
      session,
      {
        membershipId,
        ticketId,
        actionId,
        kind: 'ticket.correct',
        content: [
          expectedRevision,
          reason,
          customerName,
          customerPhone,
          promisedAt.toISOString(),
          quantities.map(({ lineId, quantity }) => [lineId, quantity]),
        ],
        roles: ['owner'],
      },
      (ticket, { transaction, access, action }) => {
        this.authorizeShop.requireServerApproval(access);
        requireAtCounter(ticket);

        if (ticket.payment) {
          throw conflict(ErrorCodes.ALREADY_PAID, 'This ticket has been paid');
        }

        requireLatest(ticket, expectedRevision);

        const { lines, ...amounts } = correctLines(ticket, quantities);
        const before = detailsOf(ticket);
        const after = { customerName, customerPhone, promisedAt, ...amounts };
        const correctedAt = nextChangeTime(ticket);

        const isPromiseMoved =
          promisedAt.getTime() !== ticket.promisedAt.getTime();

        const isCustomerChanged =
          customerName !== ticket.customerName ||
          customerPhone !== ticket.customerPhone;

        if (!isPromiseMoved && !isCustomerChanged && lines.length === 0) {
          throw badRequest('This correction changes nothing');
        }

        if (isPromiseMoved && promisedAt <= correctedAt) {
          throw badRequest('The promised time must be later than now');
        }

        if (ticket.delivery && !customerPhone) {
          throw badRequest('A delivery needs a phone number');
        }

        // The number may be what shows that this is the customer.
        if (isCustomerChanged && isLost(ticket)) {
          throw conflict(
            ErrorCodes.ON_HOLD,
            'The customer of a lost ticket stays until the hold is settled',
          );
        }

        return transaction.saveCorrection(access, {
          ticketId: ticket.id,
          revision: ticket.revision + 1,
          reason,
          before,
          after,
          customerPhoneDigits: toPhoneDigits(customerPhone ?? ''),
          lines,
          correctedAt,
          action,
        });
      },
    );

    return changed;
  }
}

function detailsOf({
  customerName,
  customerPhone,
  promisedAt,
  totalIdr,
  discount,
}: Ticket): TicketDetails {
  return {
    customerName,
    customerPhone,
    promisedAt,
    totalIdr,
    discountIdr: discount?.amountIdr ?? 0,
  };
}

function isLost({ holds }: Ticket): boolean {
  return holds.some(
    ({ kind, resolution }) => kind === 'lost_ticket' && !resolution,
  );
}

/**
 * The new amounts at the rates from intake, for the lines that change. The
 * discount is worked out again with the terms from intake, and the delivery fee
 * stays.
 */
function correctLines(
  ticket: Ticket,
  corrected: CorrectedLine[],
): { lines: LineCorrection[]; totalIdr: number; discountIdr: number } {
  const quantities = new Map(
    corrected.map(({ lineId, quantity }) => [lineId, quantity]),
  );

  const isEveryServiceOnce =
    corrected.length === ticket.lines.length &&
    ticket.lines.every(({ id }) => quantities.has(id));

  if (!isEveryServiceOnce) {
    throw badRequest('A correction names every service of the ticket once');
  }

  const priced = priceLines(
    ticket.lines.map((line) => ({
      ...line,
      quantity: quantities.get(line.id) ?? line.quantity,
    })),
  );

  const lines = priced.lines.flatMap(({ id, quantity, amountIdr }, index) => {
    const line = ticket.lines[index];

    return !line || line.quantity === quantity
      ? []
      : {
          lineId: id,
          before: { quantity: line.quantity, amountIdr: line.amountIdr },
          after: { quantity, amountIdr },
        };
  });

  const discountIdr = ticket.discount
    ? calculateDiscount(ticket.discount.promo, priced.lines)
    : 0;

  return {
    lines,
    discountIdr,
    totalIdr: withFee(priced.totalIdr - discountIdr, ticket.fee),
  };
}
