import { createHash } from 'node:crypto';
import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import type { Ticket } from '../../../database/entities';
import {
  TICKET_REPOSITORY,
  type ITicketRepository,
} from '../../../database/interfaces';
import { ApiException, ErrorCodes } from '../../../shared/errors';
import { AuthorizeShopService } from '../../shop-session/services';
import { quoteTicket } from './quote-ticket';

export type CreateTicketInput = {
  actionId: string;
  rateListVersion: number;
  customerName: string;
  customerPhone?: string;
  promisedAt: Date;
  lines: { serviceId: string; quantity: number }[];
};

const CREATE_TICKET = 'ticket.create';

/** Tells a repeated request from a changed one without storing its content. */
function fingerprint(input: CreateTicketInput): string {
  const content = JSON.stringify([
    CREATE_TICKET,
    input.rateListVersion,
    input.customerName,
    input.customerPhone ?? null,
    input.promisedAt.toISOString(),
    input.lines.map(({ serviceId, quantity }) => [
      serviceId.toLowerCase(),
      quantity,
    ]),
  ]);

  return createHash('sha256').update(content).digest('hex');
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
      const access = this.authorizeShop.requireAtShop(
        await intake.findAccess(session.session.id, session.user.id),
        ['counter'],
      );

      await intake.lockShop(access);

      const existing = await intake.findAction(access, input.actionId);

      if (existing) {
        if (existing.fingerprint !== contentFingerprint) {
          throw new ApiException({
            code: ErrorCodes.ACTION_CONTENT_MISMATCH,
            message: 'This save was already used for a different ticket',
            details: { reference: existing.ticket.reference },
            status: HttpStatus.CONFLICT,
          });
        }

        return existing.ticket;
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
        throw new ApiException({
          code: ErrorCodes.BAD_REQUEST,
          message: 'The promised time must be later than now',
          status: HttpStatus.BAD_REQUEST,
        });
      }

      return intake.createTicket(access, {
        customerName: input.customerName,
        customerPhone: input.customerPhone ?? null,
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
    });
  }
}
