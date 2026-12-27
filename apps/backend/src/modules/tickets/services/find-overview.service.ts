import { Inject, Injectable } from '@nestjs/common';
import type { ShopScope } from '../../../database/entities';
import {
  TICKET_REPOSITORY,
  type ITicketRepository,
  type TicketPage,
} from '../../../database/interfaces';
import { toOverviewTicket } from '../listed-ticket';

/** For each list. Far more than a shop should ever have late. */
const MOST_TICKETS = 200;

@Injectable()
export class FindOverviewService {
  constructor(
    @Inject(TICKET_REPOSITORY)
    private readonly ticketRepository: ITicketRepository,
  ) {}

  /** What an owner may see from elsewhere, as it is at `now`. */
  async find(scope: ShopScope, now = new Date()) {
    const { overdue, notDue, awaitingCollection, deliveries } =
      await this.ticketRepository.findOverview(scope, {
        now,
        limit: MOST_TICKETS,
      });

    const toList = ({ total, tickets }: TicketPage) => ({
      total,
      tickets: tickets.map((ticket) => toOverviewTicket(ticket, now)),
    });

    return {
      takenAt: now,
      overdue: toList(overdue),
      notDue: toList(notDue),
      awaitingCollection: toList(awaitingCollection),
      deliveries: toList(deliveries),
    };
  }
}
