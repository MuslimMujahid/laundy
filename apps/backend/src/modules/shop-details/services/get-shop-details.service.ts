import { Inject, Injectable } from '@nestjs/common';
import type { ShopDetails, ShopScope } from '../../../database/entities';
import {
  SHOP_DETAILS_REPOSITORY,
  type IShopDetailsRepository,
} from '../../../database/interfaces';

@Injectable()
export class GetShopDetailsService {
  constructor(
    @Inject(SHOP_DETAILS_REPOSITORY)
    private readonly detailsRepository: IShopDetailsRepository,
  ) {}

  /** Null for a shop that never filled anything in. */
  ifAny(scope: ShopScope): Promise<ShopDetails | null> {
    return this.detailsRepository.findCurrent(scope);
  }
}
