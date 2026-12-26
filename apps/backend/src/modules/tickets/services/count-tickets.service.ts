import { Inject, Injectable } from '@nestjs/common';
import type { ShopScope } from '../../../database/entities';
import {
  TICKET_REPOSITORY,
  type ITicketRepository,
  type TicketCounts,
} from '../../../database/interfaces';

@Injectable()
export class CountTicketsService {
  constructor(
    @Inject(TICKET_REPOSITORY)
    private readonly ticketRepository: ITicketRepository,
  ) {}

  /** How many tickets each list has at `now`. */
  count(scope: ShopScope, now = new Date()): Promise<TicketCounts> {
    return this.ticketRepository.countLists(scope, now);
  }
}
