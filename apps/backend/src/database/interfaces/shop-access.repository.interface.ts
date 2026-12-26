import { AccessRefusal, ShopAccess } from '../entities';

export interface IShopAccessRepository {
  /**
   * Null unless the person is active at the shop whose computer they signed in
   * on, or is an active owner who signed in elsewhere with a second factor.
   */
  find(sessionId: string, userId: string): Promise<ShopAccess | null>;

  /** Why `find` found nothing. */
  explainRefusal(sessionId: string, userId: string): Promise<AccessRefusal>;

  moveSessionEnd(sessionId: string, expiresAt: Date): Promise<void>;
}

export const SHOP_ACCESS_REPOSITORY = Symbol('IShopAccessRepository');
