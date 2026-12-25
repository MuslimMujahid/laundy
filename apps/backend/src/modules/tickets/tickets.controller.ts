import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { AuthorizeShopService } from '../shop-session/services';
import { ChangeLineProgressDto, CreateTicketDto } from './dto';
import {
  ChangeLineProgressService,
  CreateTicketService,
  FindTicketService,
} from './services';
import { withStatus } from './ticket-status';

@Controller('tickets')
export class TicketsController {
  constructor(
    private readonly authorizeShop: AuthorizeShopService,
    private readonly createTicket: CreateTicketService,
    private readonly changeLineProgress: ChangeLineProgressService,
    private readonly findTicket: FindTicketService,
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

  @Get('by-reference/:reference')
  async byReference(
    @Session() session: UserSession,
    @Param('reference') reference: string,
  ) {
    const access = await this.authorizeShop.atShop(session, [
      'counter',
      'processing',
    ]);

    return withStatus(await this.findTicket.byReference(access, reference));
  }
}
