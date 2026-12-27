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

  /** What staff can choose for a new order. */
  async fees(scope: ShopScope): Promise<{
    /** Null if the shop doesn't deliver. */
    deliveryFees: DeliveryFee[] | null;
    /**
     * For laundry that was fetched. Also there after the shop stopped, because
     * open requests can still become orders.
     */
    pickupFees: DeliveryFee[];
  }> {
    const settings = await this.ifAny(scope);
    const fees = settings?.fees ?? [];

    return {
      deliveryFees: settings?.offersDelivery ? fees : null,
      pickupFees: fees,
    };
  }

  couriers(scope: ShopScope): Promise<Courier[]> {
    return this.settingsRepository.findCouriers(scope);
  }
}
