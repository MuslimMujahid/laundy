import { Module } from '@nestjs/common';
import { PROMO_REPOSITORY } from '../../database/interfaces';
import { PrismaPromoRepository } from '../../database/repositories';
import { ShopSessionModule } from '../shop-session/shop-session.module';
import { PromosController } from './promos.controller';
import {
  CreatePromoService,
  EndPromoService,
  ListPromosService,
} from './services';

@Module({
  imports: [ShopSessionModule],
  controllers: [PromosController],
  providers: [
    { provide: PROMO_REPOSITORY, useClass: PrismaPromoRepository },
    CreatePromoService,
    EndPromoService,
    ListPromosService,
  ],
  exports: [ListPromosService],
})
export class PromosModule {}
