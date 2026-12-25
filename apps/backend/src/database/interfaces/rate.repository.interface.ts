import { CurrentRates, ServiceRate, ShopScope } from '../entities';
import type { IShopTransaction } from './shop-transaction.interface';

export type CreateRateListData = {
  version: number;
  /** Services that the shop already has. */
  prices: Pick<ServiceRate, 'serviceId' | 'amountIdr'>[];
  newServices: Pick<ServiceRate, 'label' | 'unit' | 'amountIdr'>[];
  membershipId: string;
  sessionId: string;
  actionId: string;
  fingerprint: string;
};

export interface IRateTransaction extends IShopTransaction {
  findCurrentRates(scope: ShopScope): Promise<CurrentRates | null>;

  /** The content that this action ID was used with, if it was used. */
  findRateListAction(
    scope: ShopScope,
    actionId: string,
  ): Promise<{ fingerprint: string } | null>;

  /** Saves the list, its new services and all its rates. */
  createRateList(scope: ShopScope, data: CreateRateListData): Promise<void>;
}

export interface IRateRepository {
  findCurrent(scope: ShopScope): Promise<CurrentRates | null>;

  /** Commits when `work` resolves. Saves nothing when it rejects. */
  runRateChange<T>(work: (change: IRateTransaction) => Promise<T>): Promise<T>;
}

export const RATE_REPOSITORY = Symbol('IRateRepository');
