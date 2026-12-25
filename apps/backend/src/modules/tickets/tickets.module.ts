import { Module } from '@nestjs/common';
import { TICKET_REPOSITORY } from '../../database/interfaces';
import { PrismaTicketRepository } from '../../database/repositories';
import { ShopSessionModule } from '../shop-session/shop-session.module';
import { ActionsController } from './actions.controller';
import {
  ChangeLineProgressService,
  ChangeTicketService,
  ConfirmCollectionService,
  CreateTicketService,
  FindTicketService,
  ListTicketsService,
  OpenHoldService,
  RecordPaymentService,
  ResolveHoldService,
  SearchTicketsService,
} from './services';
import { TicketsController } from './tickets.controller';

@Module({
  imports: [ShopSessionModule],
  controllers: [TicketsController, ActionsController],
  providers: [
    { provide: TICKET_REPOSITORY, useClass: PrismaTicketRepository },
    CreateTicketService,
    ChangeLineProgressService,
    ChangeTicketService,
    ConfirmCollectionService,
    FindTicketService,
    ListTicketsService,
    OpenHoldService,
    RecordPaymentService,
    ResolveHoldService,
    SearchTicketsService,
  ],
})
export class TicketsModule {}
