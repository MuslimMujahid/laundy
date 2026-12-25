import { Controller, Get } from '@nestjs/common';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { AuthorizeShopService } from './services';

@Controller('shop-session')
export class ShopSessionController {
  constructor(private readonly authorizeShop: AuthorizeShopService) {}

  @Get()
  async get(@Session() session: UserSession) {
    const access = await this.authorizeShop.member(session);

    return {
      shop: {
        id: access.shopId,
        name: access.shopName,
        timeZone: access.timeZone,
        operatingMode: access.operatingMode,
      },
      membershipId: access.membershipId,
      roles: access.roles,
      context: access.context,
    };
  }
}
