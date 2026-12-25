import { ShopAccess, ShopScope } from '../entities';

/** What every change at a shop needs, inside a single transaction. */
export interface IShopTransaction {
  findAccess(sessionId: string, userId: string): Promise<ShopAccess | null>;

  /**
   * Makes other changes at this shop wait until this one ends. A repeat sent at
   * the same time then finds the first one's action instead of racing it, and
   * two people finishing the last two lines can't both see the other unfinished.
   */
  lockShop(scope: ShopScope): Promise<void>;
}
