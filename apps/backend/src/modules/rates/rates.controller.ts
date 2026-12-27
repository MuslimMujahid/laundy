import { Body, Controller, Get, Post } from '@nestjs/common';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import type { CurrentRates, ServiceRate } from '../../database/entities';
import { GetDeliverySettingsService } from '../delivery-settings/services';
import { ListPromosService } from '../promos/services';
import { AuthorizeShopService } from '../shop-session/services';
import { SetRatesDto } from './dto';
import { GetCurrentRatesService, SetRatesService } from './services';

const toServices = (rates: ServiceRate[]) =>
  rates.map(({ serviceId, label, unit, amountIdr }) => ({
    serviceId,
    label,
    unit,
    amountIdr,
  }));

/** What the owner sees. A new shop has version 0 and no services. */
const toPriceList = (current: CurrentRates | null) => ({
  version: current?.version ?? 0,
  setAt: current?.setAt ?? null,
  staffName: current?.staffName ?? null,
  services: toServices(current?.rates ?? []),
});

@Controller('rates')
export class RatesController {
  constructor(
    private readonly authorizeShop: AuthorizeShopService,
    private readonly getCurrentRates: GetCurrentRatesService,
    private readonly setRates: SetRatesService,
    private readonly listPromos: ListPromosService,
    private readonly deliverySettings: GetDeliverySettingsService,
  ) {}

  @Get()
  async list(@Session() session: UserSession) {
    const access = await this.authorizeShop.owner(session);

    return toPriceList(await this.getCurrentRates.ifAny(access));
  }

  @Post()
  async set(@Session() session: UserSession, @Body() body: SetRatesDto) {
    return toPriceList(await this.setRates.set(session, body));
  }

  /** Everything that staff quote a new order with. */
  @Get('current')
  async current(@Session() session: UserSession) {
    const access = await this.authorizeShop.atShop(session, ['counter']);
    const { version, rates } = await this.getCurrentRates.forShop(access);

    return {
      version,
      services: toServices(rates),
      promos: await this.listPromos.valid(access),
      /** Null if the shop doesn't deliver. */
      deliveryFees: await this.deliverySettings.fees(access),
    };
  }
}
