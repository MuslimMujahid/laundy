import { Inject, Injectable } from '@nestjs/common';
import type {
  Courier,
  DeliveryFee,
  DeliverySettings,
  ShopScope,
} from '../../../database/entities';
import {
  DELIVERY_SETTINGS_REPOSITORY,
  type IDeliverySettingsRepository,
} from '../../../database/interfaces';

@Injectable()
export class GetDeliverySettingsService {
  constructor(
    @Inject(DELIVERY_SETTINGS_REPOSITORY)
    private readonly settingsRepository: IDeliverySettingsRepository,
  ) {}

  /** Null for a shop that never saved any. */
  ifAny(scope: ShopScope): Promise<DeliverySettings | null> {
    return this.settingsRepository.findCurrent(scope);
  }

  /** What staff can choose for a new order. Null if the shop doesn't deliver. */
  async fees(scope: ShopScope): Promise<DeliveryFee[] | null> {
    const settings = await this.ifAny(scope);

    return settings?.offersDelivery ? settings.fees : null;
  }

  couriers(scope: ShopScope): Promise<Courier[]> {
    return this.settingsRepository.findCouriers(scope);
  }
}
