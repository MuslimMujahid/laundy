import { ShopDetails, ShopScope, ShopTexts } from '../entities';
import type { IShopTransaction } from './shop-transaction.interface';

export type CreateShopDetailsData = ShopTexts & {
  version: number;
  membershipId: string;
  sessionId: string;
  actionId: string;
  fingerprint: string;
};

export interface IShopDetailsTransaction extends IShopTransaction {
  findCurrentDetails(scope: ShopScope): Promise<ShopDetails | null>;

  /** The content that this action ID was used with, if it was used. */
  findDetailsAction(
    scope: ShopScope,
    actionId: string,
  ): Promise<{ fingerprint: string } | null>;

  createDetails(scope: ShopScope, data: CreateShopDetailsData): Promise<void>;
}

export interface IShopDetailsRepository {
  /** Null for a shop that never filled anything in. */
  findCurrent(scope: ShopScope): Promise<ShopDetails | null>;

  /** Commits when `work` resolves. Saves nothing when it rejects. */
  runDetailsChange<T>(
    work: (change: IShopDetailsTransaction) => Promise<T>,
  ): Promise<T>;
}

export const SHOP_DETAILS_REPOSITORY = Symbol('IShopDetailsRepository');
