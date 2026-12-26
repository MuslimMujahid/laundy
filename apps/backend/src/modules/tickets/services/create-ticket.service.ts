import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import type { Ticket } from '../../../database/entities';
import {
  TICKET_REPOSITORY,
  type ITicketRepository,
} from '../../../database/interfaces';
import { fingerprintOf } from '../../../shared/actions';
import { ApiException, ErrorCodes, badRequest } from '../../../shared/errors';
import {
  newMessages,
  toQueued,
  toWhatsappNumber,
} from '../../../shared/messages';
import { AuthorizeShopService } from '../../shop-session/services';
import { toMessageBasis } from '../ticket-messages';
import { toPhoneDigits } from './phone-digits';
import { quoteTicket } from './quote-ticket';
import { requireSameContent } from './repeated-action';

export type CreateTicketInput = {
  /** Who the page was opened by. */
  membershipId: string;
  actionId: string;
  rateListVersion: number;
  customerName: string;
  customerPhone?: string;
  /** Whether the customer agreed to WhatsApp messages about this order. */
  whatsappUpdates?: boolean;
  promisedAt: Date;
  lines: { serviceId: string; quantity: number }[];
};

const CREATE_TICKET = 'ticket.create';

function fingerprint(input: CreateTicketInput): string {
  return fingerprintOf([
    CREATE_TICKET,
    input.rateListVersion,
    input.customerName,
    input.customerPhone ?? null,
    input.promisedAt.toISOString(),
    input.lines.map(({ serviceId, quantity }) => [
      serviceId.toLowerCase(),
      quantity,
    ]),
    ...(input.whatsappUpdates ? ['whatsapp'] : []),
  ]);
}

@Injectable()
export class CreateTicketService {
  constructor(
    @Inject(TICKET_REPOSITORY)
    private readonly ticketRepository: ITicketRepository,
    private readonly authorizeShop: AuthorizeShopService,
  ) {}

  /**
   * Saves a ticket once per action ID. A repeat returns the ticket already
   * saved, so it is checked before anything that can change over time, such as
   * the current rates or the promised time.
   */
  create(session: UserSession, input: CreateTicketInput): Promise<Ticket> {
    const contentFingerprint = fingerprint(input);

    return this.ticketRepository.runIntake(async (intake) => {
      const access = await this.authorizeShop.lockShop(
        intake,
        session,
        (found) =>
          this.authorizeShop.requireAtShopAs(input.membershipId, found, [
            'counter',
          ]),
      );

      const existing = await intake.findAction(access, input.actionId);

      if (existing) {
        return requireSameContent(existing, contentFingerprint);
      }

      const current = await intake.findCurrentRates(access);

      if (current?.version !== input.rateListVersion) {
        throw new ApiException({
          code: ErrorCodes.RATES_CHANGED,
          message: 'The rates have changed since this quote',
          status: HttpStatus.CONFLICT,
        });
      }

      const intakeAt = new Date();

      if (input.promisedAt <= intakeAt) {
        throw badRequest('The promised time must be later than now');
      }

      const customerPhone = input.customerPhone ?? null;
      const whatsappUpdates = input.whatsappUpdates ?? false;

      if (whatsappUpdates && !toWhatsappNumber(customerPhone)) {
        throw badRequest('WhatsApp messages need a mobile number');
      }

      let ticket = await intake.createTicket(access, {
        customerName: input.customerName,
        customerPhone,
        whatsappUpdates,
        customerPhoneDigits: toPhoneDigits(input.customerPhone ?? ''),
        intakeAt,
        promisedAt: input.promisedAt,
        timeZone: access.timeZone,
        ...quoteTicket(input.lines, current.rates),
        action: {
          actionId: input.actionId,
          kind: CREATE_TICKET,
          fingerprint: contentFingerprint,
          membershipId: access.membershipId,
          sessionId: session.session.id,
        },
      });

      for (const message of newMessages(null, toMessageBasis(ticket))) {
        ticket = await intake.queueMessage(
          access,
          ticket.id,
          toQueued(message, intakeAt),
        );
      }

      return ticket;
    });
  }
}
