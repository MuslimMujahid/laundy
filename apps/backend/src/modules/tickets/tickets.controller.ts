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
  ChangeLineProgressDto,
  ConfirmCollectionDto,
  CreateTicketDto,
  ListTicketsDto,
  RecordPaymentDto,
  SearchTicketsDto,
} from './dto';
import {
  ChangeLineProgressService,
  ConfirmCollectionService,
  CreateTicketService,
  FindTicketService,
  ListTicketsService,
  RecordPaymentService,
  SearchTicketsService,
} from './services';
import { withStatus } from './ticket-status';

const TICKET_STAFF: StaffRole[] = ['counter', 'processing'];

@Controller('tickets')
export class TicketsController {
  constructor(
    private readonly authorizeShop: AuthorizeShopService,
    private readonly createTicket: CreateTicketService,
    private readonly changeLineProgress: ChangeLineProgressService,
    private readonly recordPayment: RecordPaymentService,
    private readonly confirmCollection: ConfirmCollectionService,
    private readonly findTicket: FindTicketService,
    private readonly listTickets: ListTicketsService,
    private readonly searchTickets: SearchTicketsService,
  ) {}

  @Post()
  async create(@Session() session: UserSession, @Body() body: CreateTicketDto) {
    return withStatus(
      await this.createTicket.create(session, {
        ...body,
        promisedAt: new Date(body.promisedAt),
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
