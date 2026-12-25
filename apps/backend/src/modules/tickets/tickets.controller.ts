import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { AuthorizeShopService } from '../shop-session/services';
import { CreateTicketDto } from './dto';
import { CreateTicketService, FindTicketService } from './services';

@Controller('tickets')
export class TicketsController {
  constructor(
    private readonly authorizeShop: AuthorizeShopService,
    private readonly createTicket: CreateTicketService,
    private readonly findTicket: FindTicketService,
  ) {}

  @Post()
  create(@Session() session: UserSession, @Body() body: CreateTicketDto) {
    return this.createTicket.create(session, {
      ...body,
      promisedAt: new Date(body.promisedAt),
    });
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

    return this.findTicket.byReference(access, reference);
  }
}
