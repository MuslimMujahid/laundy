import { Module } from '@nestjs/common';
import { SHOP_ACCESS_REPOSITORY } from '../../database/interfaces';
import { PrismaShopAccessRepository } from '../../database/repositories';
import {
  AuthorizeShopService,
  ChooseLanguageService,
  RecordActivityService,
} from './services';
import { ShopSessionController } from './shop-session.controller';

@Module({
  controllers: [ShopSessionController],
  providers: [
    { provide: SHOP_ACCESS_REPOSITORY, useClass: PrismaShopAccessRepository },
    AuthorizeShopService,
    ChooseLanguageService,
    RecordActivityService,
  ],
  exports: [AuthorizeShopService],
})
export class ShopSessionModule {}
