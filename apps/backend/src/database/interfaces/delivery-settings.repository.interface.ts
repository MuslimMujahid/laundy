import type {
  Courier,
  DeliveryFee,
  DeliverySettings,
  ShopScope,
} from '../entities';
import type { IShopTransaction } from './shop-transaction.interface';

export type SaveDeliverySettingsData = Pick<
  DeliverySettings,
  'version' | 'offersDelivery' | 'offersPickup'
> & {
  /** In the order in which staff see them. */
  fees: Omit<DeliveryFee, 'id'>[];
  membershipId: string;
  sessionId: string;
  actionId: string;
  fingerprint: string;
};

export interface IDeliverySettingsTransaction extends IShopTransaction {
  findDeliverySettings(scope: ShopScope): Promise<DeliverySettings | null>;

  /** The content that this action ID was used with, if it was used. */
  findSettingsAction(
    scope: ShopScope,
    actionId: string,
  ): Promise<{ fingerprint: string } | null>;

  saveSettings(scope: ShopScope, data: SaveDeliverySettingsData): Promise<void>;
}

export interface IDeliverySettingsRepository {
  /** Null for a shop that never saved any, and so offers nothing. */
  findCurrent(scope: ShopScope): Promise<DeliverySettings | null>;

  /** Everyone who works at the shop now, by name. */
  findCouriers(scope: ShopScope): Promise<Courier[]>;

  /** Commits when `work` resolves. Saves nothing when it rejects. */
  runChange<T>(
    work: (change: IDeliverySettingsTransaction) => Promise<T>,
  ): Promise<T>;
}

export const DELIVERY_SETTINGS_REPOSITORY = Symbol(
  'IDeliverySettingsRepository',
);
