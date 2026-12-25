import { Inject, Injectable } from '@nestjs/common';
import type { ShopScope } from '../../../database/entities';
import {
  TICKET_REPOSITORY,
  type ITicketRepository,
  type TicketListQuery,
} from '../../../database/interfaces';
import { PaginatedResult } from '../../../shared/response';
import { toListedTicket, type ListedTicket } from '../listed-ticket';

@Injectable()
export class ListTicketsService {
  constructor(
    @Inject(TICKET_REPOSITORY)
    private readonly ticketRepository: ITicketRepository,
  ) {}

  /** One page of a list, as it is at `now`. */
  async list(
    scope: ShopScope,
    { list, limit, offset }: Omit<TicketListQuery, 'now'>,
    now = new Date(),
  ): Promise<PaginatedResult<ListedTicket>> {
    const { tickets, total } = await this.ticketRepository.findList(scope, {
      list,
      limit,
      offset,
      now,
    });

    return new PaginatedResult(
      tickets.map((ticket) => toListedTicket(ticket, now)),
      { offset, limit, total },
    );
  }
}
