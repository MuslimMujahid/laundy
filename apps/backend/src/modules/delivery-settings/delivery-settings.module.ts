import { Module } from '@nestjs/common';
import { DELIVERY_SETTINGS_REPOSITORY } from '../../database/interfaces';
import { PrismaDeliverySettingsRepository } from '../../database/repositories';
import { ShopSessionModule } from '../shop-session/shop-session.module';
import { CouriersController } from './couriers.controller';
import { DeliverySettingsController } from './delivery-settings.controller';
import {
  GetDeliverySettingsService,
  SaveDeliverySettingsService,
} from './services';

@Module({
  imports: [ShopSessionModule],
  controllers: [CouriersController, DeliverySettingsController],
  providers: [
    {
      provide: DELIVERY_SETTINGS_REPOSITORY,
      useClass: PrismaDeliverySettingsRepository,
    },
    GetDeliverySettingsService,
    SaveDeliverySettingsService,
  ],
  exports: [GetDeliverySettingsService],
})
export class DeliverySettingsModule {}
