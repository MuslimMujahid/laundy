import { Controller, Get, Param, ParseUUIDPipe } from '@nestjs/common';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { AuthorizeShopService } from '../shop-session/services';
import { FindTicketService } from './services';
import { withStatus } from './ticket-status';

/** Tells a browser that lost a reply whether its save went through. */
@Controller('actions')
export class ActionsController {
  constructor(
    private readonly authorizeShop: AuthorizeShopService,
    private readonly findTicket: FindTicketService,
  ) {}

  @Get(':actionId')
  async byId(
    @Session() session: UserSession,
    @Param('actionId', ParseUUIDPipe) id: string,
  ) {
    const access = await this.authorizeShop.atShop(session, ['counter']);

    const { actionId, kind, ticket } = await this.findTicket.byAction(
      access,
      id,
    );

    return { actionId, kind, ticket: withStatus(ticket) };
  }
}
