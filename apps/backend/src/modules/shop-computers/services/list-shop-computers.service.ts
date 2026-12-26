import { Inject, Injectable } from '@nestjs/common';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import type { ShopComputer } from '../../../database/entities';
import {
  SHOP_COMPUTER_REPOSITORY,
  type IShopComputerRepository,
} from '../../../database/interfaces';
import { AuthorizeShopService } from '../../shop-session/services';

@Injectable()
export class ListShopComputersService {
  constructor(
    @Inject(SHOP_COMPUTER_REPOSITORY)
    private readonly computerRepository: IShopComputerRepository,
    private readonly authorizeShop: AuthorizeShopService,
  ) {}

  /** Every computer that is or was registered, for an owner. */
  async list(
    session: UserSession,
  ): Promise<{ computers: ShopComputer[]; currentId: string | null }> {
    const access = await this.authorizeShop.owner(session);

    return {
      computers: await this.computerRepository.findAll(access),
      currentId: access.computer?.id ?? null,
    };
  }
}
