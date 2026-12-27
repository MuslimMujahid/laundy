import { Controller, Get, Query } from '@nestjs/common';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { AuthorizeShopService } from '../shop-session/services';
import { FindDeliverySettingsDto } from './dto';
import { GetDeliverySettingsService } from './services';

@Controller('couriers')
export class CouriersController {
  constructor(
    private readonly authorizeShop: AuthorizeShopService,
    private readonly getSettings: GetDeliverySettingsService,
  ) {}

  /** Everyone who works at the shop, for whoever sends an order out. */
  @Get()
  async find(
    @Session() session: UserSession,
    @Query() { membershipId }: FindDeliverySettingsDto,
  ) {
    return this.getSettings.couriers(
      this.authorizeShop.requireAtShopAs(
        membershipId,
        await this.authorizeShop.member(session),
        ['counter'],
      ),
    );
  }
}
