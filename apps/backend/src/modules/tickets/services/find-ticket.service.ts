import { Inject, Injectable } from '@nestjs/common';
import type {
  ShopScope,
  Ticket,
  TicketAction,
} from '../../../database/entities';
import {
  TICKET_REPOSITORY,
  type ITicketRepository,
} from '../../../database/interfaces';
import { notFound } from '../../../shared/errors';

@Injectable()
export class FindTicketService {
  constructor(
    @Inject(TICKET_REPOSITORY)
    private readonly ticketRepository: ITicketRepository,
  ) {}

  /** Ignores letter case and surrounding spaces in the reference. */
  async byReference(scope: ShopScope, reference: string): Promise<Ticket> {
    const ticket = await this.ticketRepository.findByReference(
      scope,
      reference.trim().toUpperCase(),
    );

    if (!ticket) {
      throw notFound('No ticket has this reference');
    }

    return ticket;
  }

  async byAction(scope: ShopScope, actionId: string): Promise<TicketAction> {
    const action = await this.ticketRepository.findAction(scope, actionId);

    if (!action) {
      throw notFound('No saved action has this ID');
    }

    return action;
  }
}
