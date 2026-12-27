import { Module } from '@nestjs/common';
import { SHOP_ACCESS_REPOSITORY } from '../../database/interfaces';
import { PrismaShopAccessRepository } from '../../database/repositories';
import {
  AuthorizeShopService,
  SetShopLanguageService,
  RecordActivityService,
} from './services';
import { ShopLanguageController } from './shop-language.controller';
import { ShopSessionController } from './shop-session.controller';

@Module({
  controllers: [ShopSessionController, ShopLanguageController],
  providers: [
    { provide: SHOP_ACCESS_REPOSITORY, useClass: PrismaShopAccessRepository },
    AuthorizeShopService,
    SetShopLanguageService,
    RecordActivityService,
  ],
  exports: [AuthorizeShopService],
})
export class ShopSessionModule {}
