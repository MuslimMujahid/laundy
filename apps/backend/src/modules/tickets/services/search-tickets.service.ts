import { Inject, Injectable } from '@nestjs/common';
import type { ShopScope } from '../../../database/entities';
import {
  TICKET_REPOSITORY,
  type ITicketRepository,
} from '../../../database/interfaces';
import { PaginatedResult } from '../../../shared/response';
import { toFoundTicket, type FoundTicket } from '../listed-ticket';
import { toPhoneSearch } from './phone-digits';

/** With more matches than this, staff type more instead of paging. */
const FIRST_PAGE = { limit: 50, offset: 0 };

@Injectable()
export class SearchTicketsService {
  constructor(
    @Inject(TICKET_REPOSITORY)
    private readonly ticketRepository: ITicketRepository,
  ) {}

  /** The newest tickets whose reference, name or phone number matches. */
  async search(
    scope: ShopScope,
    query: string,
  ): Promise<PaginatedResult<FoundTicket>> {
    const { tickets, total } = await this.ticketRepository.search(scope, {
      reference: query.toUpperCase(),
      name: query,
      phone: toPhoneSearch(query),
      ...FIRST_PAGE,
    });

    const now = new Date();

    return new PaginatedResult(
      tickets.map((ticket) => toFoundTicket(ticket, now)),
      { ...FIRST_PAGE, total },
    );
  }
}
