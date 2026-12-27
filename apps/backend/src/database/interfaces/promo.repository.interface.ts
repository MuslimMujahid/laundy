import type { OwnedPromo, Promo, ShopScope } from '../entities';
import type { IShopTransaction } from './shop-transaction.interface';

/** The owner who creates or ends a promo. */
export type PromoAuthor = { membershipId: string; sessionId: string };

export type CreatePromoData = Omit<Promo, 'id' | 'services'> & {
  /** Services of this shop. */
  serviceIds: string[];
  author: PromoAuthor;
  actionId: string;
  fingerprint: string;
};

/** Reads promos. A promo is over once it was ended or its last day passed. */
interface IPromoReader {
  /** Every promo that isn't over on this day, by name. */
  findOpen(scope: ShopScope, day: string): Promise<OwnedPromo[]>;
}

export interface IPromoTransaction extends IShopTransaction, IPromoReader {
  find(scope: ShopScope, id: string): Promise<OwnedPromo | null>;

  /** The content that this action ID was used with, and for which promo. */
  findAction(
    scope: ShopScope,
    actionId: string,
  ): Promise<{ fingerprint: string; id: string } | null>;

  /** Those of these services that the shop offers now. */
  findOfferedServices(scope: ShopScope, ids: string[]): Promise<string[]>;

  create(scope: ShopScope, data: CreatePromoData): Promise<OwnedPromo>;

  end(id: string, author: PromoAuthor): Promise<OwnedPromo>;
}

export interface IPromoRepository extends IPromoReader {
  /** The promos that are over on this day, the newest first. */
  findOver(scope: ShopScope, day: string, limit: number): Promise<OwnedPromo[]>;

  /** What staff may give on this day, by name. */
  findValid(scope: ShopScope, day: string): Promise<Promo[]>;

  /** Commits when `work` resolves. Saves nothing when it rejects. */
  runChange<T>(work: (change: IPromoTransaction) => Promise<T>): Promise<T>;
}

export const PROMO_REPOSITORY = Symbol('IPromoRepository');
