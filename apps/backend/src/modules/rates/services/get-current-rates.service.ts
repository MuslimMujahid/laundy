import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import type { CurrentRates, ShopScope } from '../../../database/entities';
import {
  RATE_REPOSITORY,
  type IRateRepository,
} from '../../../database/interfaces';
import { ApiException, ErrorCodes } from '../../../shared/errors';

@Injectable()
export class GetCurrentRatesService {
  constructor(
    @Inject(RATE_REPOSITORY)
    private readonly rateRepository: IRateRepository,
  ) {}

  /** The rates to quote an order with. Refuses if there are none. */
  async forShop(scope: ShopScope): Promise<CurrentRates> {
    const rates = await this.ifAny(scope);

    if (!rates) {
      throw new ApiException({
        code: ErrorCodes.NOT_FOUND,
        message: 'This shop has no rates yet',
        status: HttpStatus.NOT_FOUND,
      });
    }

    return rates;
  }

  /** The current rates, or null for a shop that is still being set up. */
  ifAny(scope: ShopScope): Promise<CurrentRates | null> {
    return this.rateRepository.findCurrent(scope);
  }
}
