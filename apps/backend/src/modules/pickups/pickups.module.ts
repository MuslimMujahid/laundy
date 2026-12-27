import { Module } from '@nestjs/common';
import { PICKUP_REPOSITORY } from '../../database/interfaces';
import { PrismaPickupRepository } from '../../database/repositories';
import { ShopSessionModule } from '../shop-session/shop-session.module';
import { PickupsController } from './pickups.controller';
import { ChangePickupService, FindPickupsService } from './services';

@Module({
  imports: [ShopSessionModule],
  controllers: [PickupsController],
  providers: [
    { provide: PICKUP_REPOSITORY, useClass: PrismaPickupRepository },
    ChangePickupService,
    FindPickupsService,
  ],
})
export class PickupsModule {}
