import { Module } from '@nestjs/common';
import { TICKET_REPOSITORY } from '../../database/interfaces';
import { PrismaTicketRepository } from '../../database/repositories';
import { DeliverySettingsModule } from '../delivery-settings/delivery-settings.module';
import { PaymentsModule } from '../payments/payments.module';
import { ShopSessionModule } from '../shop-session/shop-session.module';
import { ActionsController } from './actions.controller';
import { CustomersController } from './customers.controller';
import {
  CancelTicketService,
  ChangeDeliveryService,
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
  RecordTripService,
  ResolveHoldService,
  SearchCustomersService,
  SearchTicketsService,
} from './services';
import { OverviewController } from './overview.controller';
import { TicketsController } from './tickets.controller';

@Module({
  imports: [DeliverySettingsModule, PaymentsModule, ShopSessionModule],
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
    ChangeDeliveryService,
    ChangeLineProgressService,
    ChangeTicketService,
    CheckTicketService,
    ConfirmCollectionService,
    FindOverviewService,
    FindTicketService,
    ListTicketsService,
    OpenHoldService,
    RecordPaymentService,
    RecordTripService,
    ResolveHoldService,
    SearchCustomersService,
    SearchTicketsService,
  ],
})
export class TicketsModule {}
