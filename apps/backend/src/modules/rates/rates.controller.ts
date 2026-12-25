import { Controller, Get } from '@nestjs/common';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { AuthorizeShopService } from '../shop-session/services';
import { GetCurrentRatesService } from './services';

@Controller('rates')
export class RatesController {
  constructor(
    private readonly authorizeShop: AuthorizeShopService,
    private readonly getCurrentRates: GetCurrentRatesService,
  ) {}

  @Get('current')
  async current(@Session() session: UserSession) {
    const access = await this.authorizeShop.atShop(session, ['counter']);
    const { version, rates } = await this.getCurrentRates.forShop(access);

    return {
      version,
      services: rates.map(({ serviceId, label, unit, amountIdr }) => ({
        serviceId,
        label,
        unit,
        amountIdr,
      })),
    };
  }
}
