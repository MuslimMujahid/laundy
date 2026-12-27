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
import { AuthorizeShopService } from '../shop-session/services';
import { CreatePromoDto, PromoOwnerDto } from './dto';
import {
  CreatePromoService,
  EndPromoService,
  ListPromosService,
} from './services';

/** For an owner, at the shop or elsewhere. Staff get theirs with the rates. */
@Controller('promos')
export class PromosController {
  constructor(
    private readonly authorizeShop: AuthorizeShopService,
    private readonly listPromos: ListPromosService,
    private readonly createPromo: CreatePromoService,
    private readonly endPromo: EndPromoService,
  ) {}

  @Get()
  async list(
    @Session() session: UserSession,
    @Query() { membershipId }: PromoOwnerDto,
  ) {
    return this.listPromos.all(
      this.authorizeShop.requireOwnerAs(
        membershipId,
        await this.authorizeShop.member(session),
      ),
    );
  }

  @Post()
  create(@Session() session: UserSession, @Body() body: CreatePromoDto) {
    return this.createPromo.create(session, body);
  }

  @Post(':promoId/end')
  @HttpCode(HttpStatus.OK)
  end(
    @Session() session: UserSession,
    @Param('promoId', ParseUUIDPipe) promoId: string,
    @Body() { membershipId }: PromoOwnerDto,
  ) {
    return this.endPromo.end(session, { membershipId, promoId });
  }
}
