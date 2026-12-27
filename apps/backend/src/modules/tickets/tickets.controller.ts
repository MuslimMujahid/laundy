import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import type { ShopAccess, StaffRole } from '../../database/entities';
import { AuthorizeShopService } from '../shop-session/services';
import {
  CancelTicketDto,
  ChangeDeliveryDto,
  ChangeLineProgressDto,
  CheckTicketDto,
  ConfirmCollectionDto,
  CorrectTicketDto,
  CountTicketsDto,
  CreateTicketDto,
  DeliveryDto,
  DepartDto,
  EndTripDto,
  ListTicketsDto,
  OpenHoldDto,
  RecordPaymentDto,
  ResolveHoldDto,
  SearchTicketsDto,
} from './dto';
import {
  CancelTicketService,
  ChangeDeliveryService,
  ChangeLineProgressService,
  CheckTicketService,
  ConfirmCollectionService,
  CorrectTicketService,
  CountTicketsService,
  CreateTicketService,
  FindTicketService,
  ListTicketsService,
  OpenHoldService,
  RecordPaymentService,
  RecordTripService,
  ResolveHoldService,
  SearchTicketsService,
} from './services';
import { withStatus } from './ticket-status';

/** The owner reviews tickets at the shop, but never from elsewhere. */
const TICKET_STAFF: StaffRole[] = ['counter', 'processing', 'owner'];

const withTime = (delivery: DeliveryDto) => ({
  ...delivery,
  deliverAt: new Date(delivery.deliverAt),
});

@Controller('tickets')
export class TicketsController {
  constructor(
    private readonly authorizeShop: AuthorizeShopService,
    private readonly createTicket: CreateTicketService,
    private readonly changeLineProgress: ChangeLineProgressService,
    private readonly recordPayment: RecordPaymentService,
    private readonly confirmCollection: ConfirmCollectionService,
    private readonly changeDelivery: ChangeDeliveryService,
    private readonly recordTrip: RecordTripService,
    private readonly openHold: OpenHoldService,
    private readonly resolveHold: ResolveHoldService,
    private readonly correctTicket: CorrectTicketService,
    private readonly cancelTicket: CancelTicketService,
    private readonly checkTicket: CheckTicketService,
    private readonly findTicket: FindTicketService,
    private readonly listTickets: ListTicketsService,
    private readonly countTickets: CountTicketsService,
    private readonly searchTickets: SearchTicketsService,
  ) {}

  @Post()
  async create(
    @Session() session: UserSession,
    @Body() { delivery, ...body }: CreateTicketDto,
  ) {
    return withStatus(
      await this.createTicket.create(session, {
        ...body,
        promisedAt: new Date(body.promisedAt),
        ...(delivery ? { delivery: withTime(delivery) } : {}),
      }),
    );
  }

  @Get()
  async list(
    @Session() session: UserSession,
    @Query() { membershipId, ...query }: ListTicketsDto,
  ) {
    const access = await this.sameStaffAtShop(session, membershipId);

    return this.listTickets.list(access, query);
  }

  /** How many tickets each list has, for the tabs. */
  @Get('counts')
  async count(
    @Session() session: UserSession,
    @Query() { membershipId }: CountTicketsDto,
  ) {
    const access = await this.sameStaffAtShop(session, membershipId);

    return this.countTickets.count(access);
  }

  /** A POST, because customer details in an address would end up in logs. */
  @Post('search')
  @HttpCode(HttpStatus.OK)
  async search(
    @Session() session: UserSession,
    @Body() { membershipId, query }: SearchTicketsDto,
  ) {
    const access = await this.sameStaffAtShop(session, membershipId);

    return this.searchTickets.search(access, query);
  }

  @Post(':ticketId/lines/:lineId/progress')
  @HttpCode(HttpStatus.OK)
  async changeProgress(
    @Session() session: UserSession,
    @Param('ticketId', ParseUUIDPipe) ticketId: string,
    @Param('lineId', ParseUUIDPipe) lineId: string,
    @Body() body: ChangeLineProgressDto,
  ) {
    return withStatus(
      await this.changeLineProgress.change(session, {
        ...body,
        ticketId,
        lineId,
      }),
    );
  }

  @Post(':ticketId/payment')
  @HttpCode(HttpStatus.OK)
  async pay(
    @Session() session: UserSession,
    @Param('ticketId', ParseUUIDPipe) ticketId: string,
    @Body() body: RecordPaymentDto,
  ) {
    return withStatus(
      await this.recordPayment.record(session, { ...body, ticketId }),
    );
  }

  @Post(':ticketId/collection')
  @HttpCode(HttpStatus.OK)
  async collect(
    @Session() session: UserSession,
    @Param('ticketId', ParseUUIDPipe) ticketId: string,
    @Body() body: ConfirmCollectionDto,
  ) {
    const { ticket, isRepeat } = await this.confirmCollection.confirm(session, {
      ...body,
      ticketId,
    });

    // Only the first request may tell staff to hand over the laundry.
    return { ...withStatus(ticket), isRepeat };
  }

  /** Where the order goes, or that the customer collects it after all. */
  @Post(':ticketId/delivery')
  @HttpCode(HttpStatus.OK)
  async deliver(
    @Session() session: UserSession,
    @Param('ticketId', ParseUUIDPipe) ticketId: string,
    @Body() { delivery, ...body }: ChangeDeliveryDto,
  ) {
    return withStatus(
      await this.changeDelivery.change(session, {
        ...body,
        ticketId,
        delivery: delivery && withTime(delivery),
      }),
    );
  }

  @Post(':ticketId/trips')
  @HttpCode(HttpStatus.OK)
  async depart(
    @Session() session: UserSession,
    @Param('ticketId', ParseUUIDPipe) ticketId: string,
    @Body() body: DepartDto,
  ) {
    const { ticket, isRepeat } = await this.recordTrip.depart(session, {
      ...body,
      ticketId,
    });

    // As with a collection, only the first request may let the laundry go.
    return { ...withStatus(ticket), isRepeat };
  }

  @Post(':ticketId/trips/:tripId/result')
  @HttpCode(HttpStatus.OK)
  async endTrip(
    @Session() session: UserSession,
    @Param('ticketId', ParseUUIDPipe) ticketId: string,
    @Param('tripId', ParseUUIDPipe) tripId: string,
    @Body() body: EndTripDto,
  ) {
    return withStatus(
      await this.recordTrip.end(session, { ...body, ticketId, tripId }),
    );
  }

  @Post(':ticketId/holds')
  @HttpCode(HttpStatus.OK)
  async hold(
    @Session() session: UserSession,
    @Param('ticketId', ParseUUIDPipe) ticketId: string,
    @Body() body: OpenHoldDto,
  ) {
    return withStatus(await this.openHold.open(session, { ...body, ticketId }));
  }

  @Post(':ticketId/holds/:holdId/resolution')
  @HttpCode(HttpStatus.OK)
  async settleHold(
    @Session() session: UserSession,
    @Param('ticketId', ParseUUIDPipe) ticketId: string,
    @Param('holdId', ParseUUIDPipe) holdId: string,
    @Body() body: ResolveHoldDto,
  ) {
    return withStatus(
      await this.resolveHold.resolve(session, { ...body, ticketId, holdId }),
    );
  }

  @Post(':ticketId/correction')
  @HttpCode(HttpStatus.OK)
  async correct(
    @Session() session: UserSession,
    @Param('ticketId', ParseUUIDPipe) ticketId: string,
    @Body() body: CorrectTicketDto,
  ) {
    return withStatus(
      await this.correctTicket.correct(session, {
        ...body,
        ticketId,
        promisedAt: new Date(body.promisedAt),
      }),
    );
  }

  @Post(':ticketId/cancellation')
  @HttpCode(HttpStatus.OK)
  async cancel(
    @Session() session: UserSession,
    @Param('ticketId', ParseUUIDPipe) ticketId: string,
    @Body() body: CancelTicketDto,
  ) {
    return withStatus(
      await this.cancelTicket.cancel(session, { ...body, ticketId }),
    );
  }

  /** What an owner found out about a ticket that came back from a backup. */
  @Post(':ticketId/check')
  @HttpCode(HttpStatus.OK)
  async check(
    @Session() session: UserSession,
    @Param('ticketId', ParseUUIDPipe) ticketId: string,
    @Body() body: CheckTicketDto,
  ) {
    return withStatus(
      await this.checkTicket.check(session, { ...body, ticketId }),
    );
  }

  @Get('by-reference/:reference')
  async byReference(
    @Session() session: UserSession,
    @Param('reference') reference: string,
  ) {
    const access = await this.authorizeShop.atShop(session, TICKET_STAFF);

    return withStatus(await this.findTicket.byReference(access, reference));
  }

  /**
   * An open list refreshes by itself. After someone else signs in, it must not
   * start showing that person's shop.
   */
  private async sameStaffAtShop(
    session: UserSession,
    membershipId: string,
  ): Promise<ShopAccess> {
    return this.authorizeShop.requireAtShopAs(
      membershipId,
      await this.authorizeShop.member(session),
      TICKET_STAFF,
    );
  }
}
