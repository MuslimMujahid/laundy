import { Module } from '@nestjs/common';
import {
  SECOND_FACTOR_REPOSITORY,
  SHOP_ACCESS_REPOSITORY,
} from '../../database/interfaces';
import {
  PrismaSecondFactorRepository,
  PrismaShopAccessRepository,
} from '../../database/repositories';
import { SecondFactorController } from './second-factor.controller';
import { SecondFactorService } from './services';

@Module({
  controllers: [SecondFactorController],
  providers: [
    {
      provide: SECOND_FACTOR_REPOSITORY,
      useClass: PrismaSecondFactorRepository,
    },
    { provide: SHOP_ACCESS_REPOSITORY, useClass: PrismaShopAccessRepository },
    SecondFactorService,
  ],
})
export class SecondFactorModule {}
