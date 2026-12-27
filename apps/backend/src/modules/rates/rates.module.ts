import { Module } from '@nestjs/common';
import { RATE_REPOSITORY } from '../../database/interfaces';
import { PrismaRateRepository } from '../../database/repositories';
import { DeliverySettingsModule } from '../delivery-settings/delivery-settings.module';
import { PromosModule } from '../promos/promos.module';
import { ShopSessionModule } from '../shop-session/shop-session.module';
import { RatesController } from './rates.controller';
import { GetCurrentRatesService, SetRatesService } from './services';

@Module({
  imports: [DeliverySettingsModule, PromosModule, ShopSessionModule],
  controllers: [RatesController],
  providers: [
    { provide: RATE_REPOSITORY, useClass: PrismaRateRepository },
    GetCurrentRatesService,
    SetRatesService,
  ],
})
export class RatesModule {}
