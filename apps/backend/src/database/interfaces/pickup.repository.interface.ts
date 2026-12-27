import type {
  DeliverySettings,
  Pickup,
  PickupChange,
  PickupTerms,
  ShopScope,
} from '../entities';
import type { IShopTransaction } from './shop-transaction.interface';

/** Who made a change, and its fingerprint. */
export type PickupActionData = {
  actionId: string;
  fingerprint: string;
  membershipId: string;
  sessionId: string;
  at: Date;
};

export type SavePickupChangeData = Pick<PickupChange, 'reason'> & {
  pickupId: string;
  kind: Exclude<PickupChange['kind'], 'requested'>;
  /** The request's revision after this change. */
  revision: number;
  /** Null if they stay as they are. */
  terms: PickupTerms | null;
  action: PickupActionData;
};

export interface IPickupTransaction extends IShopTransaction {
  /** Null for a shop that never saved any, and so offers nothing. */
  findDeliverySettings(scope: ShopScope): Promise<DeliverySettings | null>;

  findPickup(scope: ShopScope, pickupId: string): Promise<Pickup | null>;

  /** What this action ID was used for, if it was used. */
  findPickupAction(
    scope: ShopScope,
    actionId: string,
  ): Promise<{ fingerprint: string; pickup: Pickup } | null>;

  /** Takes the shop's next number and saves the request with its action. */
  createPickup(
    scope: ShopScope,
    data: { terms: PickupTerms; action: PickupActionData },
  ): Promise<Pickup>;

  savePickupChange(
    scope: ShopScope,
    data: SavePickupChangeData,
  ): Promise<Pickup>;
}

export interface IPickupRepository {
  find(scope: ShopScope, pickupId: string): Promise<Pickup | null>;

  /** Every open request, and those that ended since then, by agreed time. */
  findCurrent(scope: ShopScope, endedSince: Date): Promise<Pickup[]>;

  /** Commits when `work` resolves. Saves nothing when it rejects. */
  runChange<T>(work: (change: IPickupTransaction) => Promise<T>): Promise<T>;
}

export const PICKUP_REPOSITORY = Symbol('IPickupRepository');
