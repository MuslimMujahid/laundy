import { Module } from '@nestjs/common';
import { SHOP_DETAILS_REPOSITORY } from '../../database/interfaces';
import { PrismaShopDetailsRepository } from '../../database/repositories';
import { ShopSessionModule } from '../shop-session/shop-session.module';
import { GetShopDetailsService, SetShopDetailsService } from './services';
import { ShopDetailsController } from './shop-details.controller';

@Module({
  imports: [ShopSessionModule],
  controllers: [ShopDetailsController],
  providers: [
    { provide: SHOP_DETAILS_REPOSITORY, useClass: PrismaShopDetailsRepository },
    GetShopDetailsService,
    SetShopDetailsService,
  ],
})
export class ShopDetailsModule {}
