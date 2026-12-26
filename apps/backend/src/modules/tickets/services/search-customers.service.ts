import { Inject, Injectable } from '@nestjs/common';
import type { Customer, ShopScope } from '../../../database/entities';
import {
  TICKET_REPOSITORY,
  type ITicketRepository,
} from '../../../database/interfaces';
import { toPhoneSearch } from './phone-digits';

/** As many as fit under a field. With more, staff type another letter. */
const LIMIT = 5;

@Injectable()
export class SearchCustomersService {
  constructor(
    @Inject(TICKET_REPOSITORY)
    private readonly ticketRepository: ITicketRepository,
  ) {}

  /** Who has been here before, from their earlier tickets. */
  search(scope: ShopScope, query: string): Promise<Customer[]> {
    return this.ticketRepository.searchCustomers(scope, {
      name: query,
      phone: toPhoneSearch(query),
      limit: LIMIT,
    });
  }
}
