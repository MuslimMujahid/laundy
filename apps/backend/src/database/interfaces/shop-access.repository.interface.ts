import { ShopAccess } from '../entities';

export interface IShopAccessRepository {
  /** Null unless the membership is active and the session has a context. */
  find(sessionId: string, userId: string): Promise<ShopAccess | null>;
}

export const SHOP_ACCESS_REPOSITORY = Symbol('IShopAccessRepository');
