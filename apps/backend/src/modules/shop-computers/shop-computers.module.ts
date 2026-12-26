import { Module } from '@nestjs/common';
import { SHOP_COMPUTER_REPOSITORY } from '../../database/interfaces';
import { PrismaShopComputerRepository } from '../../database/repositories';
import { ShopSessionModule } from '../shop-session/shop-session.module';
import {
  ListShopComputersService,
  RegisterShopComputerService,
  RemoveShopComputerService,
} from './services';
import { ShopComputersController } from './shop-computers.controller';

@Module({
  imports: [ShopSessionModule],
  controllers: [ShopComputersController],
  providers: [
    {
      provide: SHOP_COMPUTER_REPOSITORY,
      useClass: PrismaShopComputerRepository,
    },
    ListShopComputersService,
    RegisterShopComputerService,
    RemoveShopComputerService,
  ],
})
export class ShopComputersModule {}
