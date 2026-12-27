import { Inject, Injectable } from '@nestjs/common';
import type { Promo, ShopAccess } from '../../../database/entities';
import {
  PROMO_REPOSITORY,
  type IPromoRepository,
} from '../../../database/interfaces';
import { dayAt } from '../../../shared/calendar';
import { withState } from './describe-promo';

/** Older ones are still on the orders that got them. */
const MOST_OVER = 50;

@Injectable()
export class ListPromosService {
  constructor(
    @Inject(PROMO_REPOSITORY)
    private readonly promoRepository: IPromoRepository,
  ) {}

  /** For the owner: every promo that isn't over, then the last ones that are. */
  async all(access: ShopAccess, now = new Date()) {
    const day = dayAt(now, access.timeZone);

    const promos = [
      ...(await this.promoRepository.findOpen(access, day)),
      ...(await this.promoRepository.findOver(access, day, MOST_OVER)),
    ];

    return promos.map((promo) => withState(promo, day));
  }

  /** For staff: what they may give an order that comes in now. */
  valid(access: ShopAccess, now = new Date()): Promise<Promo[]> {
    return this.promoRepository.findValid(access, dayAt(now, access.timeZone));
  }
}
