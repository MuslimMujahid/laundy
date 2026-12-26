import { Module } from '@nestjs/common';
import { TICKET_REPOSITORY } from '../../database/interfaces';
import { PrismaTicketRepository } from '../../database/repositories';
import { PaymentsModule } from '../payments/payments.module';
import { ShopSessionModule } from '../shop-session/shop-session.module';
import { ActionsController } from './actions.controller';
import { CustomersController } from './customers.controller';
import {
  CancelTicketService,
  ChangeLineProgressService,
  ChangeTicketService,
  CheckTicketService,
  ConfirmCollectionService,
  CorrectTicketService,
  CountTicketsService,
  CreateTicketService,
  FindOverviewService,
  FindTicketService,
  ListTicketsService,
  OpenHoldService,
  RecordPaymentService,
  ResolveHoldService,
  SearchCustomersService,
  SearchTicketsService,
} from './services';
import { OverviewController } from './overview.controller';
import { TicketsController } from './tickets.controller';

@Module({
  imports: [PaymentsModule, ShopSessionModule],
  controllers: [
    TicketsController,
    ActionsController,
    CustomersController,
    OverviewController,
  ],
  providers: [
    { provide: TICKET_REPOSITORY, useClass: PrismaTicketRepository },
    CancelTicketService,
    CountTicketsService,
    CreateTicketService,
    CorrectTicketService,
    ChangeLineProgressService,
    ChangeTicketService,
    CheckTicketService,
    ConfirmCollectionService,
    FindOverviewService,
    FindTicketService,
    ListTicketsService,
    OpenHoldService,
    RecordPaymentService,
    ResolveHoldService,
    SearchCustomersService,
    SearchTicketsService,
  ],
})
export class TicketsModule {}
