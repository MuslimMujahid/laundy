import {
  AccessRefusal,
  Language,
  NoticedRecovery,
  ShopAccess,
  ShopScope,
} from '../entities';

export interface IShopAccessRepository {
  /**
   * Null unless the person is active at the shop whose computer they signed in
   * on, or is an active owner who signed in elsewhere with a second factor.
   */
  find(sessionId: string, userId: string): Promise<ShopAccess | null>;

  /** Why `find` found nothing. */
  explainRefusal(sessionId: string, userId: string): Promise<AccessRefusal>;

  /**
   * The oldest first: those begun after `startedAfter`, and those after which
   * the shop still has tickets to check.
   */
  findRecoveries(
    scope: ShopScope,
    startedAfter: Date,
  ): Promise<NoticedRecovery[]>;

  /** What this person reads Laundy in from now on. */
  setLanguage(access: ShopAccess, language: Language): Promise<void>;

  moveSessionEnd(sessionId: string, expiresAt: Date): Promise<void>;
}

export const SHOP_ACCESS_REPOSITORY = Symbol('IShopAccessRepository');
