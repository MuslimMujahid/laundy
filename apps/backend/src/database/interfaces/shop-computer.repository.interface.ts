import { ShopComputer, ShopScope } from '../entities';
import type { IShopTransaction } from './shop-transaction.interface';

/** The owner who registers or removes a computer. */
export type ShopComputerAuthor = { membershipId: string; sessionId: string };

export type RegisterShopComputerData = {
  name: string;
  keyHash: string;
  author: ShopComputerAuthor;
  actionId: string;
  fingerprint: string;
};

export interface IShopComputerTransaction extends IShopTransaction {
  find(scope: ShopScope, id: string): Promise<ShopComputer | null>;

  /** The content that this action ID was used with, and for which computer. */
  findAction(
    scope: ShopScope,
    actionId: string,
  ): Promise<{ fingerprint: string; id: string } | null>;

  register(
    scope: ShopScope,
    data: RegisterShopComputerData,
  ): Promise<ShopComputer>;

  /** The computer's earlier key stops working. */
  replaceKey(id: string, keyHash: string): Promise<void>;

  remove(id: string, author: ShopComputerAuthor): Promise<ShopComputer>;
}

export interface IShopComputerRepository {
  /** Also those that were removed, newest first. */
  findAll(scope: ShopScope): Promise<ShopComputer[]>;

  /** Commits when `work` resolves. Saves nothing when it rejects. */
  runChange<T>(
    work: (change: IShopComputerTransaction) => Promise<T>,
  ): Promise<T>;
}

export const SHOP_COMPUTER_REPOSITORY = Symbol('IShopComputerRepository');
